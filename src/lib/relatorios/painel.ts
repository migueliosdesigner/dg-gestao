/**
 * Números do dashboard de um mês, montados só com dados reais (vendas gravadas e cadastro).
 * Puro: recebe o que `carregarAnalise` trouxe e devolve tudo pronto para a tela.
 */
import type { StatusRentabilidade } from "@/lib/financeiro/status";
import { situacaoEstoque } from "@/lib/estoque/situacao";
import { aniversariantes, tarefasAtrasadas, type Aniversariante } from "./alertas";
import { montarDRE, type DespesaDRE, type DRE } from "./dre";
import { analisarGiro, type LinhaGiro, type MovimentoGiro, type ProdutoGiroEntrada } from "./giro";
import { progressoDoMes, type ProgressoMes } from "./metas";
import { descontoSemPrejuizo } from "./promocao";
import { deslocarMes, limitesDoMes, ultimosMeses } from "./periodo";
import { agruparVendas, noPeriodo, resumirVendas, serieDiaria, type Grupo, type PedidoAnalise, type ResumoVendas } from "./vendas";

export interface ProdutoPainel extends ProdutoGiroEntrada {
  status: StatusRentabilidade;
  /** Preço com lucro zero: base da sugestão de promoção das peças paradas. */
  precoMinimoCentavos?: number | null;
}

export interface EntradaPainel {
  hoje: string;
  mes: string;
  pedidos: readonly PedidoAnalise[];
  produtos: readonly ProdutoPainel[];
  variantes: readonly { produto_id: string; saldo: number; estoque_minimo: number; ativo: boolean }[];
  movimentos: readonly MovimentoGiro[];
  ultimaVenda: Readonly<Record<string, string>>;
  despesas: readonly DespesaDRE[];
  metas: readonly { mes: string; faturamentoCentavos: number }[];
  nomes: { formas: Readonly<Record<string, string>>; canais: Readonly<Record<string, string>> };
  clientes: readonly { id: string; nome: string; data_nascimento: string | null; ativo: boolean }[];
  tarefas: readonly { id: string; titulo: string; status: string; inicio: string; fim: string | null; recorrencia?: string | null }[];
  reajustesPendentes: number;
}

export const DIAS_GIRO_PAINEL = 90;

/** Primeiro dia que o painel precisa de pedidos: 5 meses antes do mês e 90 dias antes de hoje. */
export function inicioDosDadosDoPainel(mes: string, hoje: string): string {
  const seisMeses = `${deslocarMes(mes, -5)}-01`;
  const giro = inicioDoGiro(hoje);
  return seisMeses < giro ? seisMeses : giro;
}

/** Primeiro dia do giro do painel: 90 dias até hoje, contando hoje. */
export function inicioDoGiro(hoje: string): string {
  return new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) - (DIAS_GIRO_PAINEL - 1) * 86400000).toISOString().slice(0, 10);
}

/** Giro dos produtos ativos nos últimos 90 dias até hoje (independe do mês escolhido). */
export function giroDoPainel(e: Pick<EntradaPainel, "hoje" | "pedidos" | "produtos" | "movimentos" | "ultimaVenda">): LinhaGiro[] {
  const deGiro = inicioDoGiro(e.hoje);
  const vendidas = new Map(agruparVendas(noPeriodo(e.pedidos, deGiro, e.hoje), (_p, i) => (i.produto_id ? { chave: i.produto_id, nome: i.descricao } : null)).map((g) => [g.chave, g.pecas]));
  const vendas = new Map(e.produtos.map((p) => [p.id, { pecas: vendidas.get(p.id) ?? 0, ultimaVenda: e.ultimaVenda[p.id] ?? null }]));
  return analisarGiro({ produtos: e.produtos.filter((p) => p.ativo), movimentos: e.movimentos, vendas, de: deGiro, hoje: e.hoje });
}

export interface Painel {
  mes: string;
  mesAnterior: string;
  atual: ResumoVendas;
  anterior: ResumoVendas;
  /** Receita do mês ÷ receita do mês anterior − 1 (null se o anterior não vendeu). */
  variacaoReceita: number | null;
  dre: DRE;
  progresso: ProgressoMes;
  /** De onde veio a MC% do ponto de equilíbrio. */
  fonteMC: "mes" | "tres_meses" | null;
  mcUsada: number | null;
  dias: ReturnType<typeof serieDiaria>;
  porForma: Grupo[];
  porCanal: Grupo[];
  /** `pedidos` = 0 quando não há venda registrada no mês (o resultado aí seria só despesas). */
  meses: { mes: string; receita: number; resultado: number; pedidos: number }[];
  maisVendidos: Grupo[];
  maisLucrativos: Grupo[];
  menosLucrativos: Grupo[];
  paradas: (LinhaGiro & { promocao: ReturnType<typeof descontoSemPrejuizo> })[];
  valorParadoCentavos: number;
  alertas: {
    variantesRepor: number;
    variantesSemEstoque: number;
    reajustesPendentes: number;
    prejuizo: number;
    abaixoMargem: number;
    semPreco: number;
    tarefasAtrasadas: EntradaPainel["tarefas"][number][];
    aniversariantes: Aniversariante[];
  };
}

export function montarPainel(e: EntradaPainel): Painel {
  const { de, ate } = limitesDoMes(e.mes);
  const mesAnterior = deslocarMes(e.mes, -1);
  const lim = limitesDoMes(mesAnterior);
  const doMes = noPeriodo(e.pedidos, de, ate);
  const atual = resumirVendas(doMes);
  const anterior = resumirVendas(noPeriodo(e.pedidos, lim.de, lim.ate));
  const dre = montarDRE(e.pedidos, e.despesas, e.mes);

  // MC% do ponto de equilíbrio: a do mês; sem vendas no mês, a dos 3 meses anteriores.
  let fonteMC: Painel["fonteMC"] = null;
  let mcUsada: number | null = null;
  if (atual.receita > 0) {
    fonteMC = "mes";
    mcUsada = atual.mcPercentual;
  } else {
    const tres = resumirVendas(noPeriodo(e.pedidos, `${deslocarMes(e.mes, -3)}-01`, lim.ate));
    if (tres.receita > 0) {
      fonteMC = "tres_meses";
      mcUsada = tres.mcPercentual;
    }
  }
  const meta = e.metas.find((m) => m.mes === e.mes)?.faturamentoCentavos ?? null;
  const progresso = progressoDoMes({ mes: e.mes, hoje: e.hoje, receitaCentavos: atual.receita, despesasMesCentavos: dre.despesas.total, mcPercentual: mcUsada, metaCentavos: meta });

  const fimSerie = e.mes === e.hoje.slice(0, 7) ? e.hoje : ate;
  const porProduto = agruparVendas(doMes, (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao }));

  const giro = giroDoPainel(e);
  const paradas = giro.filter((g) => g.parada).sort((a, b) => b.valorParadoCentavos - a.valorParadoCentavos || (b.diasParado ?? 0) - (a.diasParado ?? 0));

  const ativos = new Set(e.produtos.filter((p) => p.ativo).map((p) => p.id));
  let repor = 0;
  let sem = 0;
  for (const v of e.variantes) {
    if (!v.ativo || !ativos.has(v.produto_id)) continue;
    const s = situacaoEstoque(v.saldo, v.estoque_minimo);
    if (s === "repor") repor++;
    if (s === "sem_estoque") sem++;
  }
  const produtosAtivos = e.produtos.filter((p) => p.ativo);
  const minimo = new Map(e.produtos.map((p) => [p.id, p.precoMinimoCentavos ?? null]));

  return {
    mes: e.mes,
    mesAnterior,
    atual,
    anterior,
    variacaoReceita: anterior.receita > 0 ? atual.receita / anterior.receita - 1 : null,
    dre,
    progresso,
    fonteMC,
    mcUsada,
    dias: serieDiaria(doMes, de, fimSerie < de ? de : fimSerie),
    porForma: agruparVendas(doMes, (p) => ({ chave: p.forma_pagamento_id ?? "-", nome: p.forma_pagamento_id ? (e.nomes.formas[p.forma_pagamento_id] ?? "Forma removida") : "Sem forma" })),
    porCanal: agruparVendas(doMes, (p) => ({ chave: p.canal_id ?? "-", nome: p.canal_id ? (e.nomes.canais[p.canal_id] ?? "Canal removido") : "Sem canal" })),
    meses: ultimosMeses(e.mes, 6).map((m) => {
      const d = montarDRE(e.pedidos, e.despesas, m);
      return { mes: m, receita: d.vendas.receita, resultado: d.resultado, pedidos: d.vendas.pedidos };
    }),
    maisVendidos: [...porProduto].sort((a, b) => b.pecas - a.pecas || b.receita - a.receita).slice(0, 5),
    maisLucrativos: [...porProduto].filter((g) => g.resultado > 0).sort((a, b) => b.resultado - a.resultado).slice(0, 5),
    menosLucrativos: [...porProduto].filter((g) => g.resultado < 0).sort((a, b) => a.resultado - b.resultado).slice(0, 5),
    paradas: paradas.slice(0, 5).map((g) => ({ ...g, promocao: descontoSemPrejuizo(g.precoCentavos, minimo.get(g.id) ?? null) })),
    valorParadoCentavos: paradas.reduce((t, g) => t + g.valorParadoCentavos, 0),
    alertas: {
      variantesRepor: repor,
      variantesSemEstoque: sem,
      reajustesPendentes: e.reajustesPendentes,
      prejuizo: produtosAtivos.filter((p) => p.status === "prejuizo").length,
      abaixoMargem: produtosAtivos.filter((p) => p.status === "abaixo_margem").length,
      semPreco: produtosAtivos.filter((p) => p.status === "dados_insuficientes").length,
      tarefasAtrasadas: tarefasAtrasadas(e.tarefas.filter((t) => !t.recorrencia), e.hoje).sort((a, b) => a.inicio.localeCompare(b.inicio)),
      aniversariantes: aniversariantes(e.clientes, e.hoje),
    },
  };
}
