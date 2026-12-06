import type { MetadataRoute } from "next";

/** Instalar no celular ("Adicionar à tela de início") abre o sistema em tela cheia com o ícone da DG. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DG Concept · Gestão",
    short_name: "DG Concept",
    description: "Gestão da Dany Gontijo Concept: vendas, estoque, clientes e finanças.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3e8dc",
    theme_color: "#3e2016",
    lang: "pt-BR",
    icons: [
      { src: "/marca/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/marca/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/marca/app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
