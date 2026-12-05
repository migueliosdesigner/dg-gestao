/** Totais de pedidos gravados (a partir dos snapshots), para listas de pedidos e clientes. */
import { dec } from "@/lib/financeiro/decimal";
import { calcularPedido } from "@/lib/financeiro/vendas";

export interface ItemGravado {
  quantidade: number;
  preco_unitario_centavos: number;
  desconto_centavos: number;
}

export interface PedidoGravado {
  id: string;
  cliente_id: string | null;
  data: string;
  status: "rascunho" | "concluido" | "cancelado";
  desconto_pedido_centavos: number;
  itens: ItemGravado[];
}

/** Total pago = Σ(qtd × preço − desconto do item) − desconto do pedido. */
export function totalDoPedido(p: Pick<PedidoGravado, "desconto_pedido_centavos" | "itens">): number {
  return p.itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos - i.desconto_centavos, 0) - p.desconto_pedido_centavos;
}

export function pecasDoPedido(p: Pick<PedidoGravado, "itens">): number {
  return p.itens.reduce((t, i) => t + i.quantidade, 0);
}

export interface ResumoCliente {
  pedidos: number;
  totalCentavos: number;
  ticketMedioCentavos: number | null;
  ultimaCompra: string | null;
}

/** Só pedidos concluídos contam (cancelados ficam fora do histórico de compras). */
export function resumirPorCliente(pedidos: readonly PedidoGravado[]): Map<string, ResumoCliente> {
  const mapa = new Map<string, ResumoCliente>();
  for (const p of pedidos) {
    if (!p.cliente_id || p.status !== "concluido") continue;
    const r = mapa.get(p.cliente_id) ?? { pedidos: 0, totalCentavos: 0, ticketMedioCentavos: null, ultimaCompra: null };
    r.pedidos += 1;
    r.totalCentavos += totalDoPedido(p);
    if (!r.ultimaCompra || p.data > r.ultimaCompra) r.ultimaCompra = p.data;
    mapa.set(p.cliente_id, r);
  }
  for (const r of mapa.values()) r.ticketMedioCentavos = r.pedidos ? Math.round(r.totalCentavos / r.pedidos) : null;
  return mapa;
}

export interface SnapshotPedido {
  desconto_pedido_centavos: number;
  taxa_pagamento_snapshot: number;
  taxa_fixa_pagamento_snapshot_centavos: number;
  taxa_canal_snapshot: number;
  comissao_snapshot: number;
  imposto_snapshot: number;
  rf_snapshot: number;
}

export interface ItemSnapshot extends ItemGravado {
  custo_unitario_snapshot_centavos: number;
  fixo_por_peca_snapshot_centavos: number;
}

/** Resultado realizado de um pedido gravado, só com os snapshots (nunca com o cadastro de hoje). */
export function calcularPedidoGravado(p: SnapshotPedido, itens: readonly ItemSnapshot[]) {
  const dv = dec(p.imposto_snapshot).plus(p.taxa_pagamento_snapshot).plus(p.taxa_canal_snapshot).plus(p.comissao_snapshot).toNumber();
  const r = calcularPedido(
    itens.map((i) => ({
      quantidade: i.quantidade,
      precoUnitarioCentavos: i.preco_unitario_centavos,
      descontoCentavos: i.desconto_centavos,
      custoUnitarioSnapshotCentavos: i.custo_unitario_snapshot_centavos,
      dvSnapshot: dv,
      rfSnapshot: p.rf_snapshot,
      fixoPorPecaSnapshotCentavos: i.fixo_por_peca_snapshot_centavos,
    })),
    { descontoPedidoCentavos: p.desconto_pedido_centavos, taxaFixaPagamentoCentavos: p.taxa_fixa_pagamento_snapshot_centavos },
  );
  return { ...r, dv };
}
