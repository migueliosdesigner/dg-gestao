import type { Metadata } from "next";
import { PaginaModuloFuturo } from "@/components/layout/pagina-modulo";

export const metadata: Metadata = { title: "Tarefas" };

export default function PaginaTarefas() {
  return <PaginaModuloFuturo href="/tarefas" />;
}
