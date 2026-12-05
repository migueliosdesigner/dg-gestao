import { describe, expect, it } from "vitest";
import { pecasDoPedido, resumirPorCliente, totalDoPedido, type PedidoGravado } from "./pedidos";

const ped = (o: Partial<PedidoGravado>): PedidoGravado => ({
  id: "1", cliente_id: "c1", data: "2026-12-01T10:00:00Z", status: "concluido", desconto_pedido_centavos: 0,
  itens: [{ quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 500 }], ...o,
});

describe("pedidos gravados", () => {
  it("total = 2 × 100,00 − 5,00 − 10,00 = 185,00", () => {
    expect(totalDoPedido(ped({ desconto_pedido_centavos: 1000 }))).toBe(18500);
    expect(pecasDoPedido(ped({}))).toBe(2);
  });
  it("resumo por cliente ignora cancelados e pedidos sem cliente", () => {
    const r = resumirPorCliente([
      ped({}),
      ped({ id: "2", data: "2026-12-03T10:00:00Z", itens: [{ quantidade: 1, preco_unitario_centavos: 5000, desconto_centavos: 0 }] }),
      ped({ id: "3", status: "cancelado", data: "2026-12-04T10:00:00Z" }),
      ped({ id: "4", cliente_id: null }),
    ]);
    // 195,00 + 50,00 = 245,00 em 2 pedidos → ticket 122,50
    expect(r.get("c1")).toEqual({ pedidos: 2, totalCentavos: 24500, ticketMedioCentavos: 12250, ultimaCompra: "2026-12-03T10:00:00Z" });
    expect(r.size).toBe(1);
  });
});
