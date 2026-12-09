import type { NextConfig } from "next";

// App interna para 3 usuarios: todas las páginas son dinámicas (leen sesión y DB),
// así que no usamos Cache Components.
const nextConfig: NextConfig = {
  // Solo desarrollo: permite abrir el server local como 127.0.0.1 además de localhost.
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  serverExternalPackages: ["@libsql/client"],
  experimental: {
    serverActions: {
      // Adjuntos de proyectos (máx. 4 MB por archivo + margen del multipart).
      // Vercel no acepta cuerpos de más de 4,5 MB en sus funciones.
      bodySizeLimit: "4.4mb",
    },
  },
};

export default nextConfig;
