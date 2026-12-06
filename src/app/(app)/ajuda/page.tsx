import type { Metadata } from "next";
import { TOPICOS_AJUDA } from "@/lib/ajuda/conteudo";
import { CentralAjuda } from "./painel";

export const metadata: Metadata = { title: "Ajuda" };

export default async function PaginaAjuda({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const sp = await searchParams;
  const aberto = TOPICOS_AJUDA.some((t) => t.id === sp.t) ? sp.t! : null;
  return <CentralAjuda aberto={aberto} />;
}
