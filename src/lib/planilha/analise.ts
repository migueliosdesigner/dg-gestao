/**
 * Números das abas de análise da planilha exportada (Painel de Vendas, DRE, Dashboard Executivo,
 * Curva ABC, Metas, Giro Estoque, Alertas). Puro: usa as mesmas regras do dashboard e dos relatórios,
 * então a planilha mostra exatamente o que o sistema mostra no dia da exportação.
 */
import { curvaABC, type LinhaABC } from "@/lib/relatorios/abc";
import { montarDRE, type DRE } from "@/lib/relatorios/dre";
import type { LinhaGiro } from "@/lib/relatorios/giro";
import { giroDoPainel, montarPainel, type EntradaPainel, type Painel } from "@/lib/relatorios/painel";
import { deslocarMes, limitesDoMes, ultimosMeses } from "@/lib/relatorios/periodo";
import { agruparVendas, noPeriodo, resumirVendas, type Grupo, type ResumoVendas } from "@/lib/relatorios/vendas";
import type { StatusRentabilidade } from "@/lib/financeiro/status";
import { situacaoEstoque } from "@/lib/estoque/situacao";
import { partesSP } from "@/lib/tarefas/datas";

export interface EntradaAnalisePlanilha extends Omit<EntradaPainel, "mes"> {
  produtos: (EntradaPainel["produtos"][number] & { status: StatusRentabilidade })[];
  variantes: (EntradaPainel["variantes"][number] & { sku: string; tamanho: string | null; cor: string | null })[];
  metas: { mes: string; faturamentoCentavos: number; pecas?: number | null; observacoes?: string | null }[];
}

export interface LinhaMeta {
  mes: string;
  metaCentavos: number | null;
  realizadoCentavos: number;
  atingimento: number | null;
  faltaCentavos: number | null;
  metaPecas: number | null;
  pecasVendidas: number;
  observacoes: string | null;
}

export interface LinhaAlerta {
  tipo: string;
  codigo: string | null;
  item: string;
  detalhe: string;
}

export interface AnalisePlanilha {
  hoje: string;
  mes: string;
  painel: Painel;
  /** Vendas de hoje, da semana (segunda a hoje), do mês e do ano. */
  periodos: { hoje: ResumoVendas; semana: ResumoVendas; mes: ResumoVendas; ano: ResumoVendas };
  /** Meses da DRE: do primeiro mês com venda nos últimos 12 até o mês atual. */
  dres: DRE[];
  /** Curva ABC por faturamento dos últimos 12 meses (até hoje). */
  abc: { de: string; ate: string; linhas: LinhaABC<Grupo>[] };
  giro: (LinhaGiro & { ultimaVenda: string | null })[];
  metas: LinhaMeta[];
  produtosAtivos: number;
  alertas: LinhaAlerta[];
}

/** Segunda-feira da semana de `dia` (como WEEKDAY(;2) do Excel). */
export function inicioDaSemana(dia: string): string {
  const t = Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10));
  const semana = (new Date(t).getUTCDay() + 6) % 7; // 0 = segunda
  return new Date(t - semana * 86400000).toISOString().slice(0, 10);
}

const dataBR = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;

export function montarAnalisePlanilha(e: EntradaAnalisePlanilha): AnalisePlanilha {
  const mes = e.hoje.slice(0, 7);
  const painel = montarPainel({ ...e, mes });
  const doze = ultimosMeses(mes, 12);
  const inicio12 = `${doze[0]}-01`;

  const dresTodos = doze.map((m) => montarDRE(e.pedidos, e.despesas, m));
  const primeiro = dresTodos.findIndex((d) => d.vendas.pedidos > 0);
  const dres = primeiro === -1 ? dresTodos.slice(-1) : dresTodos.slice(primeiro);

  const porProduto12 = agruparVendas(noPeriodo(e.pedidos, inicio12, e.hoje), (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao }));
  const abc = { de: inicio12, ate: e.hoje, linhas: curvaABC(porProduto12, (g) => g.receita, (g) => g.nome) };

  const giro = giroDoPainel(e)
    .map((g) => ({ ...g, ultimaVenda: e.ultimaVenda[g.id] ?? null }))
    .sort((a, b) => Number(b.parada) - Number(a.parada) || b.valorParadoCentavos - a.valorParadoCentavos || (b.saldo > 0 ? 1 : 0) - (a.saldo > 0 ? 1 : 0) || a.nome.localeCompare(b.nome, "pt-BR"));

  // Metas: os 12 meses e qualquer mês futuro com meta cadastrada.
  const mesesMeta = [...new Set([...doze, ...e.metas.map((m) => m.mes).filter((m) => m >= doze[0]!)])].sort();
  const metas: LinhaMeta[] = mesesMeta.map((m) => {
    const { de, ate } = limitesDoMes(m);
    const r = resumirVendas(noPeriodo(e.pedidos, de, ate));
    const meta = e.metas.find((x) => x.mes === m);
    const valor = meta && meta.faturamentoCentavos > 0 ? meta.faturamentoCentavos : null;
    return {
      mes: m,
      metaCentavos: valor,
      realizadoCentavos: r.receita,
      atingimento: valor ? r.receita / valor : null,
      faltaCentavos: valor === null ? null : Math.max(0, valor - r.receita),
      metaPecas: meta?.pecas ?? null,
      pecasVendidas: r.pecas,
      observacoes: meta?.observacoes ?? null,
    };
  });

  // Alertas: a mesma lista do dashboard, item por item.
  const produtos = new Map(e.produtos.map((p) => [p.id, p]));
  const ativos = e.produtos.filter((p) => p.ativo);
  const alertas: LinhaAlerta[] = [];
  const variantesAlerta = e.variantes
    .filter((v) => v.ativo && produtos.get(v.produto_id)?.ativo)
    .map((v) => ({ v, s: situacaoEstoque(v.saldo, v.estoque_minimo) }))
    .filter((x) => x.s !== "ok")
    .sort((a, b) => (a.s === b.s ? a.v.sku.localeCompare(b.v.sku) : a.s === "sem_estoque" ? -1 : 1));
  for (const { v, s } of variantesAlerta) {
    const nome = [produtos.get(v.produto_id)?.nome, v.cor, v.tamanho].filter((x) => x && x.trim() !== "").join(" · ");
    alertas.push({ tipo: s === "sem_estoque" ? "Sem estoque" : "Repor estoque", codigo: v.sku, item: nome, detalhe: `Saldo ${v.saldo}, mínimo ${v.estoque_minimo}` });
  }
  const porStatus: [StatusRentabilidade, string, string][] = [
    ["prejuizo", "Preço com prejuízo", "O preço praticado não cobre custos, taxas e despesas"],
    ["abaixo_margem", "Abaixo da margem", "Lucro estimado abaixo da margem desejada"],
    ["dados_insuficientes", "Sem preço ou custo", "Falta preço praticado ou custo de compra"],
  ];
  for (const [status, tipo, detalhe] of porStatus) {
    for (const p of ativos.filter((x) => x.status === status).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))) alertas.push({ tipo, codigo: p.sku, item: p.nome, detalhe });
  }
  for (const g of giro.filter((x) => x.parada)) {
    alertas.push({ tipo: "Peça parada", codigo: g.sku, item: g.nome, detalhe: `${g.diasParado} dias sem vender, ${g.saldo} em estoque` });
  }
  if (painel.alertas.reajustesPendentes > 0) {
    alertas.push({ tipo: "Reajuste pendente", codigo: null, item: `${painel.alertas.reajustesPendentes} sugestão(ões) de preço`, detalhe: "Custos ou taxas mudaram: revise em Reajustes" });
  }
  for (const t of painel.alertas.tarefasAtrasadas) {
    alertas.push({ tipo: "Tarefa atrasada", codigo: null, item: t.titulo, detalhe: `Prazo ${dataBR(partesSP(t.fim ?? t.inicio).dia)}` });
  }
  for (const a of painel.alertas.aniversariantes) {
    alertas.push({ tipo: "Aniversário", codigo: null, item: a.nome, detalhe: a.emDias === 0 ? "Hoje" : `${dataBR(a.dia)} (em ${a.emDias} dia${a.emDias > 1 ? "s" : ""})` });
  }

  return {
    hoje: e.hoje,
    mes,
    painel,
    periodos: {
      hoje: resumirVendas(noPeriodo(e.pedidos, e.hoje, e.hoje)),
      semana: resumirVendas(noPeriodo(e.pedidos, inicioDaSemana(e.hoje), e.hoje)),
      mes: painel.atual,
      ano: resumirVendas(noPeriodo(e.pedidos, `${mes.slice(0, 4)}-01-01`, e.hoje)),
    },
    dres,
    abc,
    giro,
    metas,
    produtosAtivos: ativos.length,
    alertas,
  };
}

/** Primeiro dia de pedidos que as abas de análise precisam: 12 meses até o mês de hoje (cobre o ano, o painel e o giro). */
export function inicioDosDadosDaPlanilha(hoje: string): string {
  return `${deslocarMes(hoje.slice(0, 7), -11)}-01`;
}
