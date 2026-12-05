import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Despesas" };

export default function PaginaDespesas() {
  return <PaginaModuloFuturo href="/despesas" />;
}
