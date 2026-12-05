import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Relatórios" };

export default function PaginaRelatorios() {
  return <PaginaModuloFuturo href="/relatorios" />;
}
