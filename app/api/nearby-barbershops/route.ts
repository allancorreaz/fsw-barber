import { NEARBY_ENABLED } from "@/app/_lib/config";
import { publiclyAvailableBarbershopIds } from "@/app/_lib/billing";
import { NEARBY_RADIUS_KM } from "@/app/_lib/config";
import {
  isGooglePlacesEnabled,
  loadGooglePlaces,
  loadOsmPlaces,
  type MapPlace,
} from "@/app/_lib/places";
import { reserveGoogleSearch } from "@/app/_lib/places-quota";
import { db } from "@/app/_lib/prisma";

export const maxDuration = 60;

type RegisteredBarbershop = {
  id: string;
  name: string;
  address: string;
  phones: string[];
  latitude: number | null;
  longitude: number | null;
  services: Array<{ name: string; price: { toString(): string } }>;
  rating: { average: number; count: number } | null;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizePhone(value: string) {
  return value.replace(/\D/g, "").replace(/^55/, "");
}

function distanceInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(lat2 - lat1);
  const longitudeDelta = toRadians(lon2 - lon1);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(haversine));
}

function platformInfo(match: RegisteredBarbershop) {
  return {
    id: match.id,
    rating: match.rating,
    services: match.services.map((service) => ({
      name: service.name,
      price: Number(service.price.toString()),
    })),
  };
}

/** Um lugar do mapa é a barbearia cadastrada se o nome bate e o telefone, o endereço ou a posição (até 150 m) também. */
function matchRegistered(place: MapPlace, registered: RegisteredBarbershop[]) {
  const name = normalize(place.name);
  if (!name) return null;
  const placePhone = place.phone ? normalizePhone(place.phone) : "";
  const placeAddress = place.address ? normalize(place.address) : "";

  const matches = registered.filter((shop) => {
    if (normalize(shop.name) !== name) return false;
    const phoneMatches =
      Boolean(placePhone) &&
      shop.phones.some((phone) => normalizePhone(phone) === placePhone);
    const shopAddress = normalize(shop.address);
    const addressMatches =
      placeAddress.length > 0 &&
      shopAddress.length > 0 &&
      (placeAddress === shopAddress ||
        placeAddress.includes(shopAddress) ||
        shopAddress.includes(placeAddress));
    const nearby =
      shop.latitude != null &&
      shop.longitude != null &&
      distanceInKm(
        place.latitude,
        place.longitude,
        shop.latitude,
        shop.longitude,
      ) <= 0.15;
    return phoneMatches || addressMatches || nearby;
  });
  return matches.length === 1 ? matches[0] : null;
}

async function loadRegistered(): Promise<RegisteredBarbershop[]> {
  const rows = await db.barbershop.findMany({
    where: { demoExpiresAt: null },
    select: {
      id: true,
      name: true,
      address: true,
      phones: true,
      latitude: true,
      longitude: true,
      services: {
        where: { active: true },
        select: { name: true, price: true },
      },
    },
  });
  const isAvailable = await publiclyAvailableBarbershopIds(
    rows.map((row) => row.id),
  );
  const ratings = await db.review.groupBy({
    by: ["barbershopId"],
    _avg: { rating: true },
    _count: { _all: true },
  });
  const ratingByShop = new Map(
    ratings.map((row) => [
      row.barbershopId,
      {
        average: Math.round((row._avg.rating ?? 0) * 10) / 10,
        count: row._count._all,
      },
    ]),
  );
  return rows
    .filter((row) => isAvailable(row.id))
    .map((row) => ({ ...row, rating: ratingByShop.get(row.id) ?? null }));
}

/** Google Places quando configurado; se falhar (ou não houver chave), OpenStreetMap. */
async function loadMapPlaces(latitude: number, longitude: number) {
  if (isGooglePlacesEnabled()) {
    try {
      return {
        places: await loadGooglePlaces(latitude, longitude),
        source: "Google Maps" as const,
      };
    } catch (error) {
      console.error(
        "[nearby] Google Places falhou, usando OpenStreetMap:",
        error instanceof Error ? error.message : error,
      );
    }
  }
  return {
    places: await loadOsmPlaces(latitude, longitude),
    source: "OpenStreetMap" as const,
  };
}

export async function GET(request: Request) {
  if (!NEARBY_ENABLED)
    return Response.json({ error: "Busca desativada." }, { status: 404 });
  const { searchParams } = new URL(request.url);
  const latitude = Number(searchParams.get("lat"));
  const longitude = Number(searchParams.get("lon"));

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return Response.json(
      { error: "Informe coordenadas válidas para localizar as barbearias." },
      { status: 400 },
    );
  }

  // Trava de custo: esgotado o mês, ninguém faz busca por proximidade (com ou sem conta).
  // Se o contador falhar, a rota dá erro e o Google não é chamado.
  if (isGooglePlacesEnabled() && !(await reserveGoogleSearch())) {
    return Response.json(
      {
        error:
          "A busca por localização atingiu o limite deste mês. Procure a barbearia pelo nome.",
      },
      { status: 429 },
    );
  }

  // As duas consultas rodam em paralelo. Se o mapa falhar, ainda mostramos as cadastradas.
  const [mapResult, registeredResult] = await Promise.allSettled([
    loadMapPlaces(latitude, longitude),
    loadRegistered(),
  ]);

  let places: MapPlace[] = [];
  let source = "OpenStreetMap";
  let mapUnavailable = false;
  if (mapResult.status === "fulfilled") {
    places = mapResult.value.places;
    source = mapResult.value.source;
  } else {
    console.error(
      "[nearby] mapa indisponível:",
      mapResult.reason instanceof Error
        ? mapResult.reason.message
        : mapResult.reason,
    );
    mapUnavailable = true;
  }
  const registered =
    registeredResult.status === "fulfilled" ? registeredResult.value : [];
  if (registeredResult.status === "rejected")
    console.error("[nearby] catálogo indisponível:", registeredResult.reason);

  const matchedIds = new Set<string>();
  const barbershops = places.flatMap((place) => {
    const distanceKm = distanceInKm(
      latitude,
      longitude,
      place.latitude,
      place.longitude,
    );
    if (distanceKm > NEARBY_RADIUS_KM) return [];
    const match = matchRegistered(place, registered);
    if (match) matchedIds.add(match.id);
    return [
      {
        id: place.sourceId,
        name: place.name,
        latitude: place.latitude,
        longitude: place.longitude,
        distanceKm: Math.round(distanceKm * 10) / 10,
        address: place.address,
        phone: place.phone,
        website: place.website,
        openingHours: place.openingHours,
        sourceUrl: place.sourceUrl,
        mapsUrl: place.mapsUrl,
        externalRating: place.externalRating,
        platform: match ? platformInfo(match) : null,
      },
    ];
  });

  // Cadastradas com localização que o mapa não trouxe.
  for (const shop of registered) {
    if (
      matchedIds.has(shop.id) ||
      shop.latitude == null ||
      shop.longitude == null
    )
      continue;
    const distanceKm = distanceInKm(
      latitude,
      longitude,
      shop.latitude,
      shop.longitude,
    );
    if (distanceKm > NEARBY_RADIUS_KM) continue;
    barbershops.push({
      id: `platform-${shop.id}`,
      name: shop.name,
      latitude: shop.latitude,
      longitude: shop.longitude,
      distanceKm: Math.round(distanceKm * 10) / 10,
      address: shop.address,
      phone: shop.phones[0] ?? null,
      website: null,
      openingHours: null,
      sourceUrl: null,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${shop.latitude},${shop.longitude}`,
      externalRating: null,
      platform: platformInfo(shop),
    });
  }

  // Cadastradas primeiro quando a distância é parecida; depois, pela distância.
  barbershops.sort((a, b) => {
    if (
      Boolean(a.platform) !== Boolean(b.platform) &&
      Math.abs(a.distanceKm - b.distanceKm) < 1
    )
      return a.platform ? -1 : 1;
    return a.distanceKm - b.distanceKm;
  });

  const unique = barbershops.filter(
    (item, index, list) =>
      list.findIndex(
        (other) =>
          normalize(other.name) === normalize(item.name) &&
          Math.abs(other.distanceKm - item.distanceKm) < 0.05,
      ) === index,
  );

  return Response.json(
    {
      barbershops: unique,
      count: unique.length,
      radiusKm: NEARBY_RADIUS_KM,
      source,
      mapUnavailable,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
