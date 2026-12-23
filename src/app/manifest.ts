import type { MetadataRoute } from "next";

/** Permite dejar el software como un ícono en la pantalla de inicio del iPhone, iPad, Android o PC. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dra. Angélica Gnecco",
    short_name: "Dra. Gnecco",
    lang: "es-CO",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#ffffff",
    icons: [
      { src: "/app-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png" },
      { src: "/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
