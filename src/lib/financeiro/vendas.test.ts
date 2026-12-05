import { describe, expect, it } from "vitest";
import { calcularItemPedido, calcularPedido } from "./vendas";

// 2 camisetas a 49,90 com 5,00 de desconto, CD 28,50, DV 9,5%, RF 15%
const item = {
  quantidade: 2,
  precoUnitarioCentavos: 4990,
  descontoCentavos: 500,
  custoUnitarioSnapshotCentavos: 2850,
  dvSnapshot: 0.095,
  rfSnapshot: 0.15,
};

describe("item de pedido com snapshot", () => {
  const r = calcularItemPedido(item);
  it("receita = 2 × 49,90 − 5,00 = 94,80", () => expect(r.centavos.receita).toBe(9480));
  it("CMV = 2 × 28,50 = 57,00", () => expect(r.centavos.cmv).toBe(5700));
  it("variáveis = 94,80 × 0,095 = 9,006 → 9,01", () => {
    expect(r.exato.variaveis.toString()).toBe("900.6");
    expect(r.centavos.variaveis).toBe(901);
  });
  it("MC = 94,80 − 57,00 − 9,006 = 28,794 → 28,79", () => {
    expect(r.exato.margemContribuicao.toString()).toBe("2879.4");
    expect(r.centavos.margemContribuicao).toBe(2879);
  });
  it("rateio = 94,80 × 0,15 = 14,22", () => expect(r.centavos.rateioFixo).toBe(1422));
});

describe("pedido", () => {
  it("resultado = Σ MC − Σ rateio, arredondado só no total", () => {
    const p = calcularPedido([item, item]);
    // 2 × (2879,4 − 1422) = 2914,8 → 2915 (somar os arredondados daria 2 × 1457 = 2914)
    expect(p.centavos.resultadoEstimado).toBe(2915);
    expect(p.centavos.receita).toBe(18960);
    expect(p.itens).toHaveLength(2);
  });

  it("pedido vazio zera tudo", () => {
    expect(calcularPedido([]).centavos.resultadoEstimado).toBe(0);
  });
});
