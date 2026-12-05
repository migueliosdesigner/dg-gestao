import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Dashboard" };

export default function PaginaDashboard() {
  return <PaginaModuloFuturo href="/dashboard" />;
}
