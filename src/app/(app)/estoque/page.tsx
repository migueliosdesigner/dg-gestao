import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Estoque" };

export default function PaginaEstoque() {
  return <PaginaModuloFuturo href="/estoque" />;
}
