/**
 * Dados dos gráficos do dashboard, montados num lugar só e só com dados reais.
 * Puro: recebe o que já foi carregado (vendas com snapshots, cadastro, pagamentos e contas) e devolve
 * as séries prontas. As contas são as mesmas da DRE e do PDV (resumirVendas / agruparVendas / montarDRE),
 * então os números batem entre dashboard, financeiro e DRE.
 *
 * Natureza de cada gráfico:
 * - do mês escolhido: categoria, tamanho, dia da semana, formas de pagamento, despesas, clientes, rankings;
 * - tendência (6 meses até o mês escolhido): faturamento × custos × despesas × resultado, ticket médio, meta;
 * - a partir do mês escolhido (4 meses): contas a pagar × a receber.
 * Despesas vêm do cadastro (estimado) e o "a receber" é a previsão das parcelas do cartão (estimado).
 */
import { montarDRE, type DespesaDRE } from "./dre";
import { deslocarMes, limitesDoMes, nomeDoMes, ultimosMeses } from "./periodo";
import { agruparVendas, concluidos, diaDaVenda, noPeriodo, type Grupo, type PedidoAnalise } from "./vendas";

export interface PagamentoGrafico {
  /** Dia da venda em São Paulo ("AAAA-MM-DD"). */
  dia: string;
  forma: string;
  valorCentavos: number;
  parcelas: number;
  /** Vale-troca usado (não é dinheiro novo). */
  vale: boolean;
}

export interface ContaGrafico {
  vencimento: string;
  valorCentavos: number;
  pagoEm: string | null;
  /** Pagamentos − estornos (parcial conta só o que saiu). */
  pagoCentavos: number;
}

export interface EntradaGraficos {
  mes: string;
  hoje: string;
  pedidos: readonly PedidoAnalise[];
  despesas: readonly DespesaDRE[];
  metas: readonly { mes: string; faturamentoCentavos: number }[];
  /** produto_id → categoria (nome) */
  categoriaDoProduto: ReadonlyMap<string, string | null>;
  /** variante_id → tamanho */
  tamanhoDaVariante: ReadonlyMap<string, string | null>;
  pagamentos: readonly PagamentoGrafico[];
  contas: readonly ContaGrafico[];
  /** Clientes do mês que já tinham comprado antes do mês. */
  clientesComCompraAntes: ReadonlySet<string>;
}

export interface Fatia {
  chave: string;
  nome: string;
  valor: number;
  detalhe?: string;
}

export interface MesGrafico {
  mes: string;
  rotulo: string;
  faturamento: number;
  /** Impostos + taxas + custo das peças (CMV): faturamento − margem de contribuição. */
  custos: number;
  despesas: number;
  resultado: number;
  pedidos: number;
  ticketMedio: number | null;
  meta: number | null;
}

export interface PeriodoContas {
  mes: string;
  rotulo: string;
  pagar: number;
  pago: number;
  receberEstimado: number;
}

export interface Graficos {
  mensal: MesGrafico[];
  porCategoria: Fatia[];
  porTamanho: Fatia[];
  porDiaSemana: { chave: string; nome: string; pedidos: number; receita: number }[];
  formas: Fatia[];
  despesasPorCategoria: Fatia[];
  clientes: { novas: number; recorrentes: number; receitaNovas: number; receitaRecorrentes: number; vendasSemCliente: number };
  maisVendidos: Grupo[];
  maisLucrativos: Grupo[];
  contas: PeriodoContas[];
  /** Há parcelas de cartão em aberto (sem isso o "a receber" é sempre zero). */
  temParcelado: boolean;
}

const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
/** Ordem de leitura da loja: segunda a domingo. */
const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
const MAX_FATIAS = 6;

export const diaDaSemana = (dia: string) => new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10))).getUTCDay();

/** Ordem de tamanho de roupa; o que não estiver na lista vai depois, em ordem alfabética/numérica. */
const ORDEM_TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "U", "ÚNICO", "UNICO"];
function ordemTamanho(t: string): [number, number, string] {
  const k = ORDEM_TAMANHOS.indexOf(t.toUpperCase());
  if (k >= 0) return [0, k, t];
  const n = Number(t);
  return Number.isFinite(n) ? [1, n, t] : [2, 0, t];
}

/**
 * Até `max` fatias; as menores viram "Outros" (nunca uma cor nova a mais). Só valores positivos
 * entram numa pizza: devoluções maiores que as vendas de uma categoria no mês não viram fatia negativa.
 */
export function limitarFatias(fatias: Fatia[], max = MAX_FATIAS): Fatia[] {
  const positivas = fatias.filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt-BR"));
  if (positivas.length <= max) return positivas;
  const resto = positivas.slice(max - 1);
  return [...positivas.slice(0, max - 1), { chave: "outros", nome: `Outros (${resto.length})`, valor: resto.reduce((t, f) => t + f.valor, 0) }];
}

export function montarGraficos(e: EntradaGraficos): Graficos {
  const { de, ate } = limitesDoMes(e.mes);
  const doMes = noPeriodo(e.pedidos, de, ate);

  const mensal: MesGrafico[] = ultimosMeses(e.mes, 6).map((m) => {
    const d = montarDRE(e.pedidos, e.despesas, m);
    return {
      mes: m,
      rotulo: nomeDoMes(m, true),
      faturamento: d.vendas.receita,
      custos: d.vendas.receita - d.vendas.margemContribuicao,
      despesas: d.despesas.total,
      resultado: d.resultado,
      pedidos: d.vendas.pedidos,
      ticketMedio: d.vendas.ticketMedio,
      meta: e.metas.find((x) => x.mes === m)?.faturamentoCentavos ?? null,
    };
  });

  const porCategoria = limitarFatias(
    agruparVendas(doMes, (_p, i) => {
      const nome = (i.produto_id && e.categoriaDoProduto.get(i.produto_id)) || "Sem categoria";
      return { chave: nome, nome };
    }).map((g) => ({ chave: g.chave, nome: g.nome, valor: g.receita, detalhe: `${g.pecas} peça${g.pecas === 1 ? "" : "s"}` })),
  );

  const porTamanho = agruparVendas(doMes, (_p, i) => {
    const t = e.tamanhoDaVariante.get(i.variante_id)?.trim() || "Sem tamanho";
    return { chave: t, nome: t };
  })
    .filter((g) => g.pecas > 0)
    .map((g) => ({ chave: g.chave, nome: g.nome, valor: g.pecas, detalhe: undefined as string | undefined }))
    .sort((a, b) => {
      if (a.nome === "Sem tamanho") return 1;
      if (b.nome === "Sem tamanho") return -1;
      const [x1, y1, z1] = ordemTamanho(a.nome);
      const [x2, y2, z2] = ordemTamanho(b.nome);
      return x1 - x2 || y1 - y2 || z1.localeCompare(z2, "pt-BR");
    });

  const semana = new Map(agruparVendas(doMes, (p) => ({ chave: String(diaDaSemana(diaDaVenda(p))), nome: "" })).map((g) => [g.chave, g]));
  const porDiaSemana = ORDEM_SEMANA.map((d) => ({ chave: String(d), nome: SEMANA[d]!, pedidos: semana.get(String(d))?.pedidos ?? 0, receita: semana.get(String(d))?.receita ?? 0 }));

  const formasMapa = new Map<string, number>();
  for (const p of e.pagamentos) {
    if (p.dia < de || p.dia > ate) continue;
    const nome = p.vale ? "Vale-troca" : p.forma;
    formasMapa.set(nome, (formasMapa.get(nome) ?? 0) + p.valorCentavos);
  }
  const formas = limitarFatias([...formasMapa.entries()].map(([nome, valor]) => ({ chave: nome, nome, valor })));

  const dreMes = montarDRE(e.pedidos, e.despesas, e.mes);
  const despesasPorCategoria = limitarFatias(dreMes.despesas.porCategoria.map((c) => ({ chave: c.categoria, nome: c.categoria, valor: c.centavos })));

  // Clientes: conta pessoas distintas do mês; devolução não conta como compra.
  const vendasMes = concluidos(doMes).filter((p) => !p.devolucao);
  const receitaPorCliente = new Map(agruparVendas(vendasMes.filter((p) => p.cliente_id), (p) => ({ chave: p.cliente_id!, nome: "" })).map((g) => [g.chave, g.receita]));
  let novas = 0;
  let recorrentes = 0;
  let receitaNovas = 0;
  let receitaRecorrentes = 0;
  for (const [id, receita] of receitaPorCliente) {
    if (e.clientesComCompraAntes.has(id)) {
      recorrentes++;
      receitaRecorrentes += receita;
    } else {
      novas++;
      receitaNovas += receita;
    }
  }

  const porProduto = agruparVendas(doMes, (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao.split(" · ")[0] ?? i.descricao }));

  // Contas a pagar (vencimento no mês) × a receber estimado (parcelas do cartão caem uma por mês após a venda).
  const meses = Array.from({ length: 4 }, (_, k) => deslocarMes(e.mes, k));
  const receber = new Map<string, number>();
  let temParcelado = false;
  for (const p of e.pagamentos) {
    if (p.vale || p.parcelas <= 1) continue;
    const mesVenda = p.dia.slice(0, 7);
    const base = Math.floor(p.valorCentavos / p.parcelas);
    for (let k = 1; k <= p.parcelas; k++) {
      const m = deslocarMes(mesVenda, k);
      // a última parcela leva os centavos que sobram, para a soma bater com a venda
      const valor = k === p.parcelas ? p.valorCentavos - base * (p.parcelas - 1) : base;
      if (m >= e.hoje.slice(0, 7)) temParcelado = true;
      receber.set(m, (receber.get(m) ?? 0) + valor);
    }
  }
  const contas = meses.map((m) => {
    const lim = limitesDoMes(m);
    const doPeriodo = e.contas.filter((c) => c.vencimento >= lim.de && c.vencimento <= lim.ate);
    return {
      mes: m,
      rotulo: nomeDoMes(m, true),
      pagar: doPeriodo.reduce((t, c) => t + c.valorCentavos, 0),
      pago: doPeriodo.reduce((t, c) => t + Math.min(c.pagoCentavos, c.valorCentavos), 0),
      receberEstimado: receber.get(m) ?? 0,
    };
  });

  return {
    mensal,
    porCategoria,
    porTamanho,
    porDiaSemana,
    formas,
    despesasPorCategoria,
    clientes: { novas, recorrentes, receitaNovas, receitaRecorrentes, vendasSemCliente: vendasMes.filter((p) => !p.cliente_id).length },
    maisVendidos: [...porProduto].filter((g) => g.pecas > 0).sort((a, b) => b.pecas - a.pecas || b.receita - a.receita).slice(0, 8),
    maisLucrativos: [...porProduto].filter((g) => g.resultado > 0).sort((a, b) => b.resultado - a.resultado).slice(0, 8),
    contas,
    temParcelado,
  };
}
