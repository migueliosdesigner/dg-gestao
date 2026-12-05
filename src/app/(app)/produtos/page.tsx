import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Produtos" };

export default function PaginaProdutos() {
  return <PaginaModuloFuturo href="/produtos" />;
}
