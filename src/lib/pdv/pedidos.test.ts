import { describe, expect, it } from "vitest";
import { calcularPedidoGravado, pecasDoPedido, resumirPorCliente, totalDoPedido, type PedidoGravado } from "./pedidos";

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

describe("calcularPedidoGravado", () => {
  it("usa só os snapshots: 2 × 100,00, custo 40,00, DV 6% + 4,99%, RF 15%, taxa fixa 0,40", () => {
    const r = calcularPedidoGravado(
      { desconto_pedido_centavos: 0, taxa_pagamento_snapshot: 0.0499, taxa_fixa_pagamento_snapshot_centavos: 40, taxa_canal_snapshot: 0, comissao_snapshot: 0, imposto_snapshot: 0.06, rf_snapshot: 0.15 },
      [{ quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 0, custo_unitario_snapshot_centavos: 4000, fixo_por_peca_snapshot_centavos: 0 }],
    );
    // receita 200,00 · CMV 80,00 · variáveis 200 × 10,99% = 21,98 + 0,40 = 22,38
    // MC 200 − 80 − 22,38 = 97,62 · rateio 30,00 · resultado 67,62
    expect(r.dv).toBeCloseTo(0.1099, 10);
    expect(r.centavos).toEqual({ receita: 20000, cmv: 8000, variaveis: 2238, margemContribuicao: 9762, rateioFixo: 3000, resultadoEstimado: 6762 });
  });
});
