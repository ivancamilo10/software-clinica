import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    qualities: [75, 90],
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    authInterrupts: true, // habilita forbidden() → página 403 por rol
  },
  // Fotos ilustradas de la historia de ejemplo, que se puede crear desde «Pacientes».
  outputFileTracingIncludes: { "/pacientes": ["./scripts/ejemplo/*.jpg"] },
  poweredByHeader: false,
  // El indicador de desarrollo de Next.js va a la derecha para no tapar el menú lateral.
  devIndicators: { position: "bottom-right" },
  // Cabeceras de seguridad para todas las páginas (datos de salud: nada de iframes ni rastreo de origen).
  async headers() {
    return [
      { source: "/modelos/:path*", headers: [{ key: "Cache-Control", value: "private, max-age=31536000, immutable" }] }, // llevan la versión en el nombre
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
        ],
      },
    ];
  },
  // PGlite (Postgres local de desarrollo) usa WASM y archivos propios: no se empaqueta.
  serverExternalPackages: ["@electric-sql/pglite"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
