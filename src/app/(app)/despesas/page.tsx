import { CalendarClock, Percent, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { listarCategorias } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { formatarMoeda, formatarPercentual } from "@/lib/formatos";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { limitesDoMes } from "@/lib/relatorios/periodo";
import { obterSessao } from "@/lib/supabase/sessao";
import { ContasDoMes, type ContaDaLista } from "./contas";
import { PainelDespesas } from "./painel";

export const metadata: Metadata = { title: "Despesas" };

export default async function PaginaDespesas({ searchParams }: { searchParams: Promise<{ mes?: string; nova?: string }> }) {
  const { supabase } = await obterSessao();
  const hoje = diaEmSaoPaulo(new Date());
  const sp = await searchParams;
  const pedido = sp.mes;
  const abrirNova = sp.nova === "1";
  const mes = pedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoje.slice(0, 7);
  const { de, ate } = limitesDoMes(mes);
  let dados;
  try {
    const [loja, categorias, contas] = await Promise.all([
      carregarLoja(supabase),
      listarCategorias(supabase, "despesa"),
      // Sem a migration 0010 a tabela não existe: a tela explica em vez de quebrar.
      supabase.from("contas_pagar").select("id, despesa_id, descricao, categoria_id, valor_centavos, vencimento, pago_em, observacoes").gte("vencimento", de).lte("vencimento", ate),
    ]);
    dados = {
      loja,
      categorias,
      disponivel: !contas.error,
      contas: (contas.data ?? []).map((c): ContaDaLista => ({ ...c, valor_centavos: Number(c.valor_centavos) })),
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Despesas" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, categorias, contas, disponivel } = dados;
  const ctx = loja.contexto;
  const fixas = arredondarCentavos(ctx.despesasFixasMensaisCentavos);
  const ativas = loja.despesas.filter((d) => d.ativa);
  const porPeca = ctx.rateio.metodo === "valor_por_peca";

  return (
    <>
      <CabecalhoPagina titulo="Despesas e contas" descricao="O que vence em cada mês e as despesas da loja que entram no preço das peças." />
      <ContasDoMes mes={mes} hoje={hoje} contas={contas} categorias={categorias} disponivel={disponivel} despesasAtivas={loja.despesas.filter((d) => d.ativa).length} abrirNova={abrirNova} />
      <h2 className="mb-3 font-serif text-2xl font-semibold text-marrom">Despesas cadastradas</h2>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Despesas fixas por mês" valor={formatarMoeda(fixas)} icone={Wallet} tipo="estimado" detalhe="Ativas, convertidas para mês" />
        <CartaoKpi
          rotulo={porPeca ? "Valor fixo por peça" : "Rateio sobre o preço"}
          valor={
            porPeca
              ? formatarMoeda(ctx.rateio.valorPorPecaCentavos === null ? null : arredondarCentavos(ctx.rateio.valorPorPecaCentavos))
              : ctx.rateio.rf === null
                ? "—"
                : formatarPercentual(ctx.rateio.rf.toNumber(), 1)
          }
          icone={Percent}
          tipo="estimado"
          detalhe={porPeca ? (ctx.rateio.manual ? "Valor digitado em Configurações" : "Fixas ÷ peças previstas") : ctx.rateio.rf === null ? "Informe o faturamento em Configurações" : "Fixas ÷ faturamento de referência"}
          destaque={!porPeca && ctx.rateio.rf === null && fixas > 0 ? "alerta" : "normal"}
        />
        <CartaoKpi rotulo="Despesas ativas" valor={ativas.length} icone={Receipt} detalhe={`${loja.despesas.length - ativas.length} inativas`} />
        <CartaoKpi
          rotulo="Faturamento de referência"
          valor={formatarMoeda(loja.configuracao ? Number(loja.configuracao.faturamento_referencia_centavos) : null)}
          icone={CalendarClock}
          detalhe="Definido em Configurações"
        />
      </div>
      <PainelDespesas despesas={loja.despesas} categorias={categorias} abrirNova={abrirNova && !disponivel} />
    </>
  );
}
