import type { NextConfig } from "next";

// App interna para 3 usuarios: todas las páginas son dinámicas (leen sesión y DB),
// así que no usamos Cache Components.
const nextConfig: NextConfig = {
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
};

export default nextConfig;
