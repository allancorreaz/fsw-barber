import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "/barbershops",
    "/sobre",
    "/ajuda",
    "/termos",
    "/privacidade",
    "/cookies",
    "/reembolso",
  ].map((path) => ({ url: `https://fsw-barber-iota.vercel.app${path}` }));
}
