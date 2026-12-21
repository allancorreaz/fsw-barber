import "server-only";
import { unstable_cache } from "next/cache";
import { NEARBY_RADIUS_KM } from "@/app/_lib/config";

/**
 * Fontes de barbearias próximas. Cada fonte devolve o mesmo formato (MapPlace),
 * então a rota não precisa saber de onde o dado veio.
 *
 * - OpenStreetMap (grátis): cache compartilhado de 6 h entre servidores.
 * - Google Places (pago, opcional): ativado por GOOGLE_MAPS_API_KEY; sem cache,
 *   porque os termos do Google não permitem guardar os dados dos lugares.
 */
export type MapPlace = {
  sourceId: string;
  source: "osm" | "google";
  name: string;
  latitude: number;
  longitude: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  sourceUrl: string | null;
  mapsUrl: string;
  externalRating: { average: number; count: number } | null;
};

const mapsSearchUrl = (latitude: number, longitude: number) =>
  `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

function safeWebsite(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(
      value.match(/^https?:\/\//i) ? value : `https://${value}`,
    );
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* OpenStreetMap (Overpass)                                            */
/* ------------------------------------------------------------------ */

type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function buildOsmAddress(tags: Record<string, string>) {
  if (tags["addr:full"]) return tags["addr:full"];
  const street = [tags["addr:street"], tags["addr:housenumber"]]
    .filter(Boolean)
    .join(", ");
  const locality = [tags["addr:suburb"], tags["addr:city"]]
    .filter(Boolean)
    .join(" · ");
  return [street, locality].filter(Boolean).join(" — ") || null;
}

function osmToPlace(element: OsmElement): MapPlace | null {
  const tags = element.tags ?? {};
  const name = tags.name?.trim();
  const latitude = element.lat ?? element.center?.lat;
  const longitude = element.lon ?? element.center?.lon;
  if (!name || typeof latitude !== "number" || typeof longitude !== "number")
    return null;
  return {
    sourceId: `${element.type}-${element.id}`,
    source: "osm",
    name,
    latitude,
    longitude,
    address: buildOsmAddress(tags),
    phone: tags.phone ?? tags["contact:phone"] ?? tags.mobile ?? null,
    website: safeWebsite(tags.website ?? tags["contact:website"]),
    openingHours: tags.opening_hours ?? null,
    sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    mapsUrl: mapsSearchUrl(latitude, longitude),
    externalRating: null,
  };
}

/** Consulta todos os espelhos do Overpass ao mesmo tempo e fica com a primeira resposta válida. */
async function fetchOsmGrid(
  gridLat: number,
  gridLon: number,
): Promise<MapPlace[]> {
  // Área quadrada (bbox) que cobre o raio + 1 km de folga pelo arredondamento da grade.
  const reachKm = NEARBY_RADIUS_KM + 1;
  const latDelta = reachKm / 111.32;
  const lonDelta = reachKm / (111.32 * Math.cos((gridLat * Math.PI) / 180));
  const bbox = [
    gridLat - latDelta,
    gridLon - lonDelta,
    gridLat + latDelta,
    gridLon + lonDelta,
  ]
    .map((value) => value.toFixed(5))
    .join(",");
  const query = `[out:json][timeout:25][bbox:${bbox}];
(
  nwr["shop"="barber"];
  nwr["shop"="hairdresser"]["male"="yes"];
  nwr["shop"="hairdresser"]["name"~"barb",i];
  nwr["craft"="hairdresser"]["name"~"barb",i];
);
out center tags qt;`;

  const controllers = OVERPASS_ENDPOINTS.map(() => new AbortController());
  const attempt = async (endpoint: string, index: number) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json",
        "User-Agent":
          "FSWBarber/1.0 (+https://github.com/allancorreaz/fsw-barber)",
      },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.any([
        controllers[index].signal,
        AbortSignal.timeout(28_000),
      ]),
      cache: "no-store",
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => ""))
        .slice(0, 120)
        .replace(/\s+/g, " ");
      throw new Error(
        `${endpoint} respondeu HTTP ${response.status}: ${detail}`,
      );
    }
    const payload = (await response.json()) as {
      elements?: OsmElement[];
      remark?: string;
    };
    if (payload.remark && /runtime error|timed out/i.test(payload.remark)) {
      throw new Error(
        `${endpoint} abortou a consulta: ${payload.remark.slice(0, 120)}`,
      );
    }
    return Array.isArray(payload.elements) ? payload.elements : [];
  };

  try {
    const elements = await Promise.any(
      OVERPASS_ENDPOINTS.map((endpoint, index) => attempt(endpoint, index)),
    );
    controllers.forEach((controller) => controller.abort());
    return elements
      .map(osmToPlace)
      .filter((place): place is MapPlace => place !== null);
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error];
    for (const reason of reasons) {
      console.error(
        "[places] Overpass erro:",
        reason instanceof Error ? `${reason.name}: ${reason.message}` : reason,
      );
    }
    throw new Error("O mapa colaborativo está temporariamente indisponível.");
  }
}

/**
 * Cache compartilhado (Vercel Data Cache) por célula de ~1 km, válido por 6 h.
 * Erros não são guardados; se a renovação falhar, o Next continua servindo o resultado anterior.
 */
const cachedOsmGrid = unstable_cache(fetchOsmGrid, ["osm-barbershops-v1"], {
  revalidate: 6 * 60 * 60,
});

export function loadOsmPlaces(latitude: number, longitude: number) {
  return cachedOsmGrid(
    Math.round(latitude * 100) / 100,
    Math.round(longitude * 100) / 100,
  );
}

/* ------------------------------------------------------------------ */
/* Google Places API (New) — opcional                                  */
/* ------------------------------------------------------------------ */

export function isGooglePlacesEnabled() {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY);
}

type GooglePlace = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
};

/** Até 20 barbearias mais próximas (limite da API por chamada). */
export async function loadGooglePlaces(
  latitude: number,
  longitude: number,
): Promise<MapPlace[]> {
  const response = await fetch(
    "https://places.googleapis.com/v1/places:searchNearby",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY ?? "",
        "X-Goog-FieldMask": [
          "places.id",
          "places.displayName",
          "places.formattedAddress",
          "places.location",
          "places.rating",
          "places.userRatingCount",
          "places.nationalPhoneNumber",
          "places.websiteUri",
          "places.googleMapsUri",
          "places.regularOpeningHours.weekdayDescriptions",
        ].join(","),
      },
      body: JSON.stringify({
        includedTypes: ["barber_shop"],
        maxResultCount: 20,
        rankPreference: "DISTANCE",
        languageCode: "pt-BR",
        regionCode: "BR",
        locationRestriction: {
          circle: {
            center: { latitude, longitude },
            radius: NEARBY_RADIUS_KM * 1000,
          },
        },
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(
      `Google Places respondeu HTTP ${response.status}: ${detail}`,
    );
  }
  const payload = (await response.json()) as { places?: GooglePlace[] };
  return (payload.places ?? []).flatMap((place) => {
    const name = place.displayName?.text?.trim();
    if (!name || !place.location) return [];
    return [
      {
        sourceId: `google-${place.id}`,
        source: "google" as const,
        name,
        latitude: place.location.latitude,
        longitude: place.location.longitude,
        address: place.formattedAddress ?? null,
        phone: place.nationalPhoneNumber ?? null,
        website: safeWebsite(place.websiteUri),
        openingHours:
          place.regularOpeningHours?.weekdayDescriptions?.join(" · ") ?? null,
        sourceUrl: place.googleMapsUri ?? null,
        mapsUrl:
          place.googleMapsUri ??
          mapsSearchUrl(place.location.latitude, place.location.longitude),
        externalRating:
          typeof place.rating === "number"
            ? { average: place.rating, count: place.userRatingCount ?? 0 }
            : null,
      },
    ];
  });
}
