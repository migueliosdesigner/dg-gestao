import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarPedidosAnalise } from "@/lib/dados/analise";
import { exigir } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { produtoParaPrecificar } from "@/lib/dados/mapeadores";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { resumirVendas } from "@/lib/relatorios/vendas";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelSimuladores, type DadosSimuladores } from "./painel";

export const metadata: Metadata = { title: "Simuladores" };

const DIAS_REFERENCIA = 90;

export default async function PaginaSimuladores() {
  const { supabase } = await obterSessao();
  let dados: DadosSimuladores;
  try {
    const hoje = diaEmSaoPaulo(new Date());
    const t = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) - (DIAS_REFERENCIA - 1) * 86400000;
    const desde = new Date(t).toISOString().slice(0, 10);
    const [loja, produtos, pedidos] = await Promise.all([
      carregarLoja(supabase),
      supabase.from("produtos").select("*").eq("ativo", true).order("nome").then((r) => exigir(r, "produtos")),
      carregarPedidosAnalise(supabase, desde),
    ]);
    const vendas = resumirVendas(pedidos);
    dados = {
      entradas: loja.entradas,
      formas: loja.formas.filter((f) => f.ativa).map((f) => ({ nome: f.nome, taxaPercentual: Number(f.taxa_percentual), taxaFixaCentavos: Number(f.taxa_fixa_centavos) })),
      canais: loja.canais.filter((c) => c.ativo).map((c) => ({ nome: c.nome, taxaPercentual: Number(c.taxa_percentual), comissaoPercentual: Number(c.comissao_percentual) })),
      produtos: produtos.map((p) => ({ id: p.id, nome: p.nome, sku: p.sku, ...produtoParaPrecificar(p) })),
      despesasFixasMensaisCentavos: Math.round(loja.contexto.despesasFixasMensaisCentavos.toNumber()),
      vendasRecentes: vendas.pedidos > 0 ? { dias: DIAS_REFERENCIA, mcPercentual: vendas.mcPercentual, precoMedioPecaCentavos: vendas.pecas ? Math.round(vendas.receita / vendas.pecas) : null, pedidos: vendas.pedidos } : null,
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Simuladores" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelSimuladores {...dados} />;
}
