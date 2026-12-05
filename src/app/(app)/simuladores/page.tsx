import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Simuladores" };

export default function PaginaSimuladores() {
  return <PaginaModuloFuturo href="/simuladores" />;
}
