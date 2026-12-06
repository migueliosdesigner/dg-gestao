import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarEstoque } from "@/lib/dados/estoque";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelEtiquetas, type VarianteEtiqueta } from "./painel";

export const metadata: Metadata = { title: "Etiquetas" };

export default async function PaginaEtiquetas({ searchParams }: { searchParams: Promise<{ peca?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await obterSessao();
  let lista: VarianteEtiqueta[];
  try {
    const { pecas } = await carregarEstoque(supabase);
    lista = pecas
      .filter((p) => p.ativo)
      .flatMap((p) =>
        p.variantes
          .filter((v) => v.ativo)
          .map((v) => ({ id: v.variante_id, pecaId: p.id, peca: p.nome, rotulo: v.rotulo === v.sku ? "" : v.rotulo, sku: v.sku, precoCentavos: p.precoCentavos, saldo: Math.max(0, v.saldo) })),
      );
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Etiquetas" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelEtiquetas variantes={lista} pecaInicial={sp.peca ?? null} />;
}
