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
  // Cabeçalhos de segurança: impede que o sistema seja aberto dentro de outro site (clickjacking),
  // que o navegador "adivinhe" tipos de arquivo e que endereços internos vazem para links externos.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
