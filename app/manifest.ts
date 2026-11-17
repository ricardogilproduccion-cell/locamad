import type { MetadataRoute } from "next";

// Manifiesto de la PWA (se sirve en /manifest.webmanifest). Los iconos están en public/icons.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LocaMAD · Estudio de Localizaciones",
    short_name: "LocaMAD",
    description: "Catálogo y mapa logístico de localizaciones para rodajes en Madrid, también sin conexión.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: "#14362B",
    background_color: "#F8F8F6",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
