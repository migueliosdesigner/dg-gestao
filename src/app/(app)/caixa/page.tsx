import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarCaixa, type DadosCaixa } from "@/lib/dados/caixa";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelCaixa } from "./painel";

export const metadata: Metadata = { title: "Caixa do dia" };

export default async function PaginaCaixa({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { supabase } = await obterSessao();
  const hoje = diaEmSaoPaulo(new Date());
  const pedido = (await searchParams).dia;
  const dia = pedido && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido <= hoje ? pedido : hoje;
  let dados: DadosCaixa;
  try {
    dados = await carregarCaixa(supabase, dia);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Caixa do dia" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return (
    <>
      <CabecalhoPagina titulo="Caixa do dia" descricao="Quanto entrou em cada forma de pagamento e se o dinheiro da gaveta bate." />
      <PainelCaixa key={dia} dia={dia} hoje={hoje} dados={dados} />
    </>
  );
}
