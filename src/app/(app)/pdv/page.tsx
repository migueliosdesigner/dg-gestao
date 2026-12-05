import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "PDV e pedidos" };

export default function PaginaPdv() {
  return <PaginaModuloFuturo href="/pdv" />;
}
