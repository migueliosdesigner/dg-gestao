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
import { normalizarConta, type PagamentoConta } from "@/lib/despesas/contas";
import { somarDias } from "@/lib/tarefas/automaticos";
import { ContasDoMes, type ContaDaLista, type PeriodoContas } from "./contas";
import { PainelDespesas } from "./painel";

export const metadata: Metadata = { title: "Despesas" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PaginaDespesas({ searchParams }: { searchParams: Promise<{ mes?: string; nova?: string; periodo?: string; conta?: string; pagar?: string }> }) {
  const { supabase } = await obterSessao();
  const hoje = diaEmSaoPaulo(new Date());
  const sp = await searchParams;
  const pedido = sp.mes;
  const abrirNova = sp.nova === "1";
  const mes = pedido && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoje.slice(0, 7);
  const periodo: PeriodoContas = sp.periodo === "vencidas" || sp.periodo === "proximos" ? sp.periodo : "mes";
  const { de, ate } = limitesDoMes(mes);
  // Links da agenda: ?conta= destaca a conta; ?pagar= já abre o pagamento.
  const foco = sp.conta && UUID.test(sp.conta) ? sp.conta : null;
  const pagar = sp.pagar && UUID.test(sp.pagar) ? sp.pagar : null;
  let dados;
  try {
    // "*": funciona com e sem a coluna pago_centavos (migration 0012); sem a 0010 a tabela não existe e a tela explica.
    const base = supabase.from("contas_pagar").select("*");
    const consulta =
      periodo === "vencidas"
        ? base.lt("vencimento", hoje).is("pago_em", null).order("vencimento").limit(500)
        : periodo === "proximos"
          ? base.gte("vencimento", hoje).lte("vencimento", somarDias(hoje, 30)).is("pago_em", null).order("vencimento").limit(500)
          : base.gte("vencimento", de).lte("vencimento", ate);
    const [loja, categorias, contas] = await Promise.all([carregarLoja(supabase), listarCategorias(supabase, "despesa"), consulta]);
    const lista = (contas.data ?? []).map((c): ContaDaLista => {
      const n = normalizarConta(c);
      return { id: n.id, despesa_id: n.despesa_id, descricao: n.descricao, categoria_id: n.categoria_id, valor_centavos: n.valor_centavos, vencimento: n.vencimento, pago_em: n.pago_em, pago_centavos: n.pago_centavos, observacoes: n.observacoes };
    });
    // Histórico de pagamentos (migration 0012). Sem a tabela, a tela avisa e não deixa registrar.
    const ids = lista.map((c) => c.id);
    const pags = contas.error
      ? null
      : await supabase
          .from("contas_pagamentos")
          .select("id, conta_id, tipo, estorno_de, data, valor_centavos, forma, observacao, criado_em")
          .in("conta_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
          .order("criado_em");
    dados = {
      loja,
      categorias,
      disponivel: !contas.error,
      pagamentosDisponivel: !!pags && !pags.error,
      contas: lista,
      pagamentos: (pags?.data ?? []).map((p): PagamentoConta => ({ ...p, tipo: p.tipo as PagamentoConta["tipo"], valor_centavos: Number(p.valor_centavos) })),
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Despesas" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, categorias, contas, disponivel, pagamentos, pagamentosDisponivel } = dados;
  const ctx = loja.contexto;
  const fixas = arredondarCentavos(ctx.despesasFixasMensaisCentavos);
  const ativas = loja.despesas.filter((d) => d.ativa);
  const porPeca = ctx.rateio.metodo === "valor_por_peca";

  return (
    <>
      <CabecalhoPagina titulo="Despesas e contas" descricao="O que vence em cada mês e as despesas da loja que entram no preço das peças." />
      <ContasDoMes
        mes={mes}
        periodo={periodo}
        hoje={hoje}
        contas={contas}
        pagamentos={pagamentos}
        pagamentosDisponivel={pagamentosDisponivel}
        categorias={categorias}
        disponivel={disponivel}
        despesasAtivas={loja.despesas.filter((d) => d.ativa).length}
        abrirNova={abrirNova}
        foco={foco}
        abrirPagamento={pagar}
      />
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
