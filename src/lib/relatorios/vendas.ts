/**
 * Análise das vendas realizadas, só com os snapshots gravados em cada pedido (nunca com o cadastro de hoje).
 * Puro: sem React, sem Supabase. Valores exatos (Decimal) somados e arredondados só no resultado final.
 *
 * Por item (docs/FORMULAS.md, "Vendas realizadas"), com o que é do pedido repartido entre os itens
 * proporcionalmente à receita de cada um, para que a soma dos itens seja exatamente o pedido:
 *   desconto do pedido_i = D × receita_i ÷ Σ receita
 *   receita líquida_i    = q × preço − desconto_i − desconto do pedido_i
 *   impostos_i           = receita líquida_i × imposto
 *   taxas_i              = receita líquida_i × (pagamento + canal + comissão) + taxa fixa × receita_i ÷ Σ receita
 *   CMV_i                = q × custo snapshot
 *   MC_i                 = receita líquida_i − impostos_i − taxas_i − CMV_i
 *   rateio_i             = receita líquida_i × RF + q × valor fixo por peça
 *
 * Devoluções e trocas entram como um "pedido ao contrário" no dia em que aconteceram (pedidoDaDevolucao):
 * as mesmas contas com quantidade negativa e os snapshots do pedido original. Receita, impostos, taxas % e rateio
 * voltam na proporção das peças devolvidas; o CMV volta só das peças que retornaram ao estoque (peça com defeito
 * continua como custo); a taxa fixa da transação não volta. Receita bruta e descontos da venda original
 * não mudam: o valor devolvido fica numa linha própria (devoluções), e receita = bruta − descontos − devoluções.
 */
import { Decimal, ZERO, arredondarCentavos, dec } from "@/lib/financeiro/decimal";
import type { ItemSnapshot, SnapshotPedido } from "@/lib/pdv/pedidos";
import { partesSP } from "@/lib/tarefas/datas";

export interface ItemAnalise extends ItemSnapshot {
  /** Id do item no pedido (para casar com as devoluções). */
  id?: string;
  variante_id: string;
  produto_id: string | null;
  descricao: string;
}

export interface PedidoAnalise extends SnapshotPedido {
  id: string;
  numero: number;
  data: string;
  status: "rascunho" | "concluido" | "cancelado";
  cliente_id: string | null;
  forma_pagamento_id: string | null;
  canal_id: string | null;
  itens: ItemAnalise[];
  /** Pedido ao contrário que representa uma devolução (mesmo id do pedido original). */
  devolucao?: boolean;
}

export interface Exato {
  receitaBruta: Decimal;
  descontos: Decimal;
  receita: Decimal;
  impostos: Decimal;
  taxas: Decimal;
  cmv: Decimal;
  mc: Decimal;
  rateio: Decimal;
  pecas: number;
  /** Receita líquida devolvida (positiva), já descontada de `receita`. */
  devolucoes: Decimal;
}

export interface Totais {
  receitaBruta: number;
  descontos: number;
  receita: number;
  impostos: number;
  taxas: number;
  cmv: number;
  margemContribuicao: number;
  rateio: number;
  resultado: number;
  pecas: number;
  devolucoes: number;
  /** MC ÷ receita líquida (null sem receita). */
  mcPercentual: number | null;
  resultadoPercentual: number | null;
}

export const vazio = (): Exato => ({ receitaBruta: ZERO, descontos: ZERO, receita: ZERO, impostos: ZERO, taxas: ZERO, cmv: ZERO, mc: ZERO, rateio: ZERO, pecas: 0, devolucoes: ZERO });

export function somarExato(a: Exato, b: Exato): Exato {
  return {
    receitaBruta: a.receitaBruta.plus(b.receitaBruta),
    descontos: a.descontos.plus(b.descontos),
    receita: a.receita.plus(b.receita),
    impostos: a.impostos.plus(b.impostos),
    taxas: a.taxas.plus(b.taxas),
    cmv: a.cmv.plus(b.cmv),
    mc: a.mc.plus(b.mc),
    rateio: a.rateio.plus(b.rateio),
    pecas: a.pecas + b.pecas,
    devolucoes: a.devolucoes.plus(b.devolucoes),
  };
}

export function totais(e: Exato): Totais {
  const receita = arredondarCentavos(e.receita);
  const resultado = e.mc.minus(e.rateio);
  return {
    receitaBruta: arredondarCentavos(e.receitaBruta),
    descontos: arredondarCentavos(e.descontos),
    receita,
    impostos: arredondarCentavos(e.impostos),
    taxas: arredondarCentavos(e.taxas),
    cmv: arredondarCentavos(e.cmv),
    margemContribuicao: arredondarCentavos(e.mc),
    rateio: arredondarCentavos(e.rateio),
    resultado: arredondarCentavos(resultado),
    pecas: e.pecas,
    devolucoes: arredondarCentavos(e.devolucoes),
    mcPercentual: e.receita.gt(0) ? e.mc.div(e.receita).toNumber() : null,
    resultadoPercentual: e.receita.gt(0) ? resultado.div(e.receita).toNumber() : null,
  };
}

/** Cada item do pedido com a sua parte exata do pedido. */
export function analisarItens(p: PedidoAnalise): { item: ItemAnalise; exato: Exato }[] {
  const brutas = p.itens.map((i) => dec(i.quantidade).mul(i.preco_unitario_centavos).minus(i.desconto_centavos));
  const soma = brutas.reduce((t, r) => t.plus(r), ZERO);
  const n = p.itens.length;
  // Sem receita (peças dadas de brinde), a taxa fixa vai inteira no primeiro item.
  const fracao = (k: number) => (!soma.isZero() ? brutas[k]!.div(soma) : dec(k === 0 ? 1 : 0));
  const taxasPct = dec(p.taxa_pagamento_snapshot).plus(p.taxa_canal_snapshot).plus(p.comissao_snapshot);
  return p.itens.map((item, k) => {
    const f = n ? fracao(k) : ZERO;
    const descPedido = dec(p.desconto_pedido_centavos).mul(f);
    const receitaBruta = dec(item.quantidade).mul(item.preco_unitario_centavos);
    const receita = brutas[k]!.minus(descPedido);
    const impostos = receita.mul(p.imposto_snapshot);
    const taxas = receita.mul(taxasPct).plus(dec(p.taxa_fixa_pagamento_snapshot_centavos).mul(f));
    const cmv = dec(item.quantidade).mul(item.custo_unitario_snapshot_centavos);
    const mc = receita.minus(impostos).minus(taxas).minus(cmv);
    const rateio = receita.mul(p.rf_snapshot).plus(dec(item.quantidade).mul(item.fixo_por_peca_snapshot_centavos));
    // Na devolução, bruta e descontos ficam como na venda original; o que volta aparece só em `devolucoes`,
    // para a DRE fechar: receita bruta − descontos − devoluções = receita de vendas.
    if (p.devolucao) return { item, exato: { receitaBruta: ZERO, descontos: ZERO, receita, impostos, taxas, cmv, mc, rateio, pecas: item.quantidade, devolucoes: receita.neg() } };
    return { item, exato: { receitaBruta, descontos: dec(item.desconto_centavos).plus(descPedido), receita, impostos, taxas, cmv, mc, rateio, pecas: item.quantidade, devolucoes: ZERO } };
  });
}

export function exatoDoPedido(p: PedidoAnalise): Exato {
  return analisarItens(p).reduce((t, x) => somarExato(t, x.exato), vazio());
}

export const concluidos = (pedidos: readonly PedidoAnalise[]) => pedidos.filter((p) => p.status === "concluido");

export interface ResumoVendas extends Totais {
  pedidos: number;
  ticketMedio: number | null;
  pecasPorPedido: number | null;
}

/** Só pedidos concluídos. */
export function resumirVendas(pedidos: readonly PedidoAnalise[]): ResumoVendas {
  const ok = concluidos(pedidos);
  const e = ok.reduce((t, p) => somarExato(t, exatoDoPedido(p)), vazio());
  const t = totais(e);
  // Devolução não é um pedido a mais: conta só nos valores.
  const n = ok.filter((p) => !p.devolucao).length;
  return {
    ...t,
    pedidos: n,
    ticketMedio: n ? arredondarCentavos(e.receita.div(n)) : null,
    pecasPorPedido: n ? t.pecas / n : null,
  };
}

export interface DevolucaoAnalise {
  data: string;
  itens: { pedido_item_id: string; quantidade: number; voltou_estoque: boolean }[];
}

/**
 * Devolução como pedido ao contrário, com os snapshots do pedido original e a data da devolução.
 * Para cada item devolvido, f = quantidade devolvida ÷ vendida:
 *   quantidade = −q devolvida · desconto do item = −desconto × f · custo = custo snapshot (0 se não voltou ao estoque)
 *   desconto do pedido = −D × Σ(receita_i × f) ÷ Σ receita (a mesma parte que o item levou na venda)
 *   taxa fixa = 0 (a operadora não devolve)
 */
export function pedidoDaDevolucao(original: PedidoAnalise, dev: DevolucaoAnalise): PedidoAnalise {
  const bruto = (i: ItemSnapshot) => dec(i.quantidade).mul(i.preco_unitario_centavos).minus(i.desconto_centavos);
  const somaOriginal = original.itens.reduce((t, i) => t.plus(bruto(i)), ZERO);
  let somaDevolvida = ZERO;
  const itens: ItemAnalise[] = [];
  for (const d of dev.itens) {
    const item = original.itens.find((i) => i.id === d.pedido_item_id);
    if (!item || d.quantidade <= 0 || item.quantidade <= 0) continue;
    const f = dec(Math.min(d.quantidade, item.quantidade)).div(item.quantidade);
    somaDevolvida = somaDevolvida.plus(bruto(item).mul(f));
    itens.push({
      ...item,
      quantidade: -Math.min(d.quantidade, item.quantidade),
      desconto_centavos: dec(item.desconto_centavos).mul(f).neg().toNumber(),
      custo_unitario_snapshot_centavos: d.voltou_estoque ? item.custo_unitario_snapshot_centavos : 0,
    });
  }
  const descontoPedido = somaOriginal.gt(0) ? dec(original.desconto_pedido_centavos).mul(somaDevolvida).div(somaOriginal).neg().toNumber() : 0;
  return { ...original, data: dev.data, status: "concluido", devolucao: true, desconto_pedido_centavos: descontoPedido, taxa_fixa_pagamento_snapshot_centavos: 0, itens };
}

export interface Grupo extends Totais {
  chave: string;
  nome: string;
  pedidos: number;
}

/**
 * Agrupa as vendas concluídas por uma chave do pedido (forma, canal, cliente, dia) ou do item (produto, variante).
 * `pedidos` conta pedidos distintos em cada grupo.
 */
export function agruparVendas(
  pedidos: readonly PedidoAnalise[],
  chave: (p: PedidoAnalise, i: ItemAnalise) => { chave: string; nome: string } | null,
): Grupo[] {
  const mapa = new Map<string, { nome: string; e: Exato; pedidos: Set<string> }>();
  for (const p of concluidos(pedidos)) {
    for (const { item, exato } of analisarItens(p)) {
      const c = chave(p, item);
      if (!c) continue;
      const g = mapa.get(c.chave) ?? { nome: c.nome, e: vazio(), pedidos: new Set<string>() };
      g.e = somarExato(g.e, exato);
      if (!p.devolucao) g.pedidos.add(p.id);
      mapa.set(c.chave, g);
    }
  }
  return [...mapa.entries()].map(([k, g]) => ({ chave: k, nome: g.nome, pedidos: g.pedidos.size, ...totais(g.e) })).sort((a, b) => b.receita - a.receita);
}

export const diaDaVenda = (p: Pick<PedidoAnalise, "data">) => partesSP(p.data).dia;

/** Receita, resultado e pedidos de cada dia entre `de` e `ate` (inclusive), com zero nos dias sem venda. */
export function serieDiaria(pedidos: readonly PedidoAnalise[], de: string, ate: string): { dia: string; receita: number; resultado: number; pedidos: number }[] {
  const grupos = new Map(agruparVendas(pedidos, (p) => ({ chave: diaDaVenda(p), nome: diaDaVenda(p) })).map((g) => [g.chave, g]));
  const saida: { dia: string; receita: number; resultado: number; pedidos: number }[] = [];
  const fim = Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10));
  for (let t = Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10)); t <= fim; t += 86400000) {
    const dia = new Date(t).toISOString().slice(0, 10);
    const g = grupos.get(dia);
    saida.push({ dia, receita: g?.receita ?? 0, resultado: g?.resultado ?? 0, pedidos: g?.pedidos ?? 0 });
  }
  return saida;
}

/** Filtra pedidos pelo dia de São Paulo, de `de` a `ate` inclusive. */
export function noPeriodo<T extends Pick<PedidoAnalise, "data">>(pedidos: readonly T[], de: string, ate: string): T[] {
  return pedidos.filter((p) => {
    const d = diaDaVenda(p);
    return d >= de && d <= ate;
  });
}
