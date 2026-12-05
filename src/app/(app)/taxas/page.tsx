import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Taxas e canais" };

export default function PaginaTaxas() {
  return <PaginaModuloFuturo href="/taxas" />;
}
