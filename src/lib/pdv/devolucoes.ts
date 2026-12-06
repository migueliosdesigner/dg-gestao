/**
 * Valor de uma devolução, com a mesma regra de registrar_devolucao (migration 0010). Puro.
 *
 * Receita líquida do item = q × preço − desconto do item − desconto do pedido × (q × preço − desconto) ÷ Σ itens
 * Valor devolvido         = receita líquida do item × quantidade devolvida ÷ quantidade vendida (arredondado ao centavo, meio para cima)
 */
import { arredondarCentavos, dec, ZERO } from "@/lib/financeiro/decimal";

export interface ItemVendido {
  id: string;
  quantidade: number;
  preco_unitario_centavos: number;
  desconto_centavos: number;
}

export function valorDevolvido(itens: readonly ItemVendido[], descontoPedidoCentavos: number, itemId: string, quantidade: number): number {
  const item = itens.find((i) => i.id === itemId);
  if (!item || quantidade <= 0) return 0;
  const bruto = (i: ItemVendido) => dec(i.quantidade).mul(i.preco_unitario_centavos).minus(i.desconto_centavos);
  const soma = itens.reduce((t, i) => t.plus(bruto(i)), ZERO);
  let liquido = bruto(item);
  if (soma.gt(0)) liquido = liquido.minus(dec(descontoPedidoCentavos).mul(liquido).div(soma));
  const v = arredondarCentavos(liquido.mul(Math.min(quantidade, item.quantidade)).div(item.quantidade));
  return Math.max(0, v);
}

export function totalDevolvido(itens: readonly ItemVendido[], descontoPedidoCentavos: number, selecao: readonly { itemId: string; quantidade: number }[]): number {
  return selecao.reduce((t, s) => t + valorDevolvido(itens, descontoPedidoCentavos, s.itemId, s.quantidade), 0);
}
