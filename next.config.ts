import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App privado e autenticado: todas as páginas dependem da sessão (cookies),
  // então o Cache Components não traz ganho aqui e fica desligado.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
