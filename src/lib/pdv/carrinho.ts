/**
 * Resumo do carrinho do PDV com o mesmo motor das vendas gravadas (calcularPedido).
 * O banco recalcula e grava os snapshots; aqui é a prévia que a proprietária vê antes de confirmar.
 */
import { calcularPedido, type PedidoResultado } from "@/lib/financeiro/vendas";
import { dec } from "@/lib/financeiro/decimal";
import type { ContextoLoja } from "@/lib/financeiro/contexto";

export interface ItemCarrinho {
  variante_id: string;
  descricao: string;
  quantidade: number;
  preco_unitario_centavos: number;
  desconto_centavos: number;
  /** CD da peça (compra + frete + embalagem + outros), como o banco grava. */
  custo_centavos: number;
  saldo: number;
}

export interface TaxasVenda {
  imposto: number;
  pagamento: number;
  taxaFixaPagamentoCentavos: number;
  canal: number;
  comissao: number;
}

export interface ResumoCarrinho {
  subtotal: number;
  descontos: number;
  total: number;
  pecas: number;
  dv: number;
  pedido: PedidoResultado;
  /** Margem de contribuição sobre o total (null sem total). */
  margemContribuicao: number | null;
  /** Resultado estimado (MC − rateio) sobre o total. */
  margemResultado: number | null;
  /** Linhas com quantidade acima do saldo. */
  semEstoque: string[];
}

/** Rateio e valor fixo por peça como o banco calcula em registrar_venda. */
export function rateioDaVenda(ctx: ContextoLoja): { rf: number; fixoPorPeca: number } {
  if (ctx.rateio.metodo === "valor_por_peca") {
    return { rf: 0, fixoPorPeca: ctx.rateio.valorPorPecaCentavos ? Math.round(ctx.rateio.valorPorPecaCentavos.toNumber()) : 0 };
  }
  const rf = ctx.rateio.rf ? ctx.rateio.rf.toDecimalPlaces(6).toNumber() : 0;
  return { rf: Math.min(rf, 0.999999), fixoPorPeca: 0 };
}

export function resumirCarrinho(itens: readonly ItemCarrinho[], taxas: TaxasVenda, ctx: ContextoLoja, descontoPedidoCentavos: number): ResumoCarrinho {
  const dv = dec(taxas.imposto).plus(taxas.pagamento).plus(taxas.canal).plus(taxas.comissao).toNumber();
  const { rf, fixoPorPeca } = rateioDaVenda(ctx);
  const pedido = calcularPedido(
    itens.map((i) => ({
      quantidade: i.quantidade,
      precoUnitarioCentavos: i.preco_unitario_centavos,
      descontoCentavos: i.desconto_centavos,
      custoUnitarioSnapshotCentavos: i.custo_centavos,
      dvSnapshot: dv,
      rfSnapshot: rf,
      fixoPorPecaSnapshotCentavos: fixoPorPeca,
    })),
    { descontoPedidoCentavos, taxaFixaPagamentoCentavos: taxas.taxaFixaPagamentoCentavos },
  );
  const subtotal = itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos, 0);
  const descontos = itens.reduce((t, i) => t + i.desconto_centavos, 0) + descontoPedidoCentavos;
  const total = subtotal - descontos;
  return {
    subtotal,
    descontos,
    total,
    pecas: itens.reduce((t, i) => t + i.quantidade, 0),
    dv,
    pedido,
    margemContribuicao: total > 0 ? pedido.centavos.margemContribuicao / total : null,
    margemResultado: total > 0 ? pedido.centavos.resultadoEstimado / total : null,
    semEstoque: itens.filter((i) => i.quantidade > i.saldo).map((i) => i.descricao),
  };
}

/** Desconto digitado em % do subtotal → centavos (meio para cima). */
export function descontoPercentual(subtotalCentavos: number, percentual: number): number {
  return dec(subtotalCentavos).mul(percentual).toDecimalPlaces(0, 4 /* ROUND_HALF_UP */).toNumber();
}
