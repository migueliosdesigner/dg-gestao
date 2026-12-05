import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarEstoque, type DadosEstoque } from "@/lib/dados/estoque";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelEstoque } from "./painel";

export const metadata: Metadata = { title: "Estoque" };

export default async function PaginaEstoque() {
  const { supabase } = await obterSessao();
  let dados: DadosEstoque;
  try {
    dados = await carregarEstoque(supabase);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Estoque" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelEstoque {...dados} />;
}
