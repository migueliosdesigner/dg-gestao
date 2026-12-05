/** Totais de pedidos gravados (a partir dos snapshots), para listas de pedidos e clientes. */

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
