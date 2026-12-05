/**
 * Conferência das fórmulas do sistema com as da planilha original (aba Precificação, linhas 8+).
 * Planilha:  I = custos fixos ÷ peças · L = E + F + E×G + H + I · N = L ÷ (1 − M − J − K)
 *            P = (O − L − O×J − O×K) ÷ O · R = O − L − O×J − O×K
 * Exemplo do produto P001 da planilha: compra 25,00, frete 2,00, outros 1,50, cartão 3,5%,
 * comissão 5%, margem 30%, preço 49,90; custos fixos 3.000,00 para 200 peças (15,00 por peça).
 */
import { describe, expect, it } from "vitest";
import { calcularPrecificacao } from "./precificacao";

const planilha = (o: { E: number; F: number; G: number; H: number; I: number; J: number; K: number; M: number; O: number }) => {
  const L = o.E + o.F + o.E * o.G + o.H + o.I;
  const N = L / (1 - o.M - o.J - o.K);
  const R = o.O - L - o.O * o.J - o.O * o.K;
  return { L, N, R, P: R / o.O };
};

describe("sistema × planilha", () => {
  it("sem imposto e com o método valor por peça, o preço sugerido é igual ao da planilha", () => {
    const p = planilha({ E: 25, F: 2, G: 0, H: 1.5, I: 15, J: 0.035, K: 0.05, M: 0.3, O: 49.9 });
    // L = 43,50 · N = 43,50 ÷ 0,615 = 70,7317… → 70,73 · R = 49,90 − 43,50 − 1,7465 − 2,495 = 2,1585
    expect(p.L).toBeCloseTo(43.5, 10);
    const r = calcularPrecificacao({
      custos: { custoAquisicaoCentavos: 2500, freteRateadoCentavos: 200, outrosCustosCentavos: 150 },
      dv: 0.085,
      rf: 0,
      valorFixoPorPecaCentavos: 1500,
      margemDesejada: 0.3,
      precoPraticadoCentavos: 4990,
    });
    expect(r.centavos.precoSugerido).toBe(Math.round(p.N * 100)); // 7073
    expect(r.centavos.lucroEstimado).toBe(Math.round(p.R * 100)); // 216
    expect(r.razoes.margemLucro).toBeCloseTo(p.P, 10); // 4,33%
    expect(r.status).toBe("abaixo_margem"); // a planilha mostraria "AJUSTAR"
  });

  it("com imposto, a planilha cobra 8% sobre o custo; o sistema cobra sobre o preço (sugerido maior e mais seguro)", () => {
    const p = planilha({ E: 25, F: 2, G: 0.08, H: 1.5, I: 15, J: 0.035, K: 0.05, M: 0.3, O: 49.9 });
    // Planilha: L = 45,50 → N = 73,98. Sistema: CD 43,50, DV 16,5% → 43,50 ÷ (1 − 0,165 − 0,30) = 81,31
    expect(Math.round(p.N * 100)).toBe(7398);
    const r = calcularPrecificacao({
      custos: { custoAquisicaoCentavos: 2500, freteRateadoCentavos: 200, outrosCustosCentavos: 150 },
      dv: 0.165,
      rf: 0,
      valorFixoPorPecaCentavos: 1500,
      margemDesejada: 0.3,
      precoPraticadoCentavos: 4990,
    });
    expect(r.centavos.precoSugerido).toBe(8131);
    // Com 8% sobre 81,31 = 6,50 de imposto; a planilha reservaria só 2,00 (8% de 25,00).
  });
});
