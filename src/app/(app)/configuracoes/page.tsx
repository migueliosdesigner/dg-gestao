import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Configurações" };

export default function PaginaConfiguracoes() {
  return <PaginaModuloFuturo href="/configuracoes" />;
}
