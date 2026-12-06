import { describe, expect, it } from "vitest";
import { resumirCaixa } from "./resumo";

describe("fechamento de caixa", () => {
  it("soma por forma, separa o vale e calcula o dinheiro esperado na gaveta", () => {
    const r = resumirCaixa({
      pagamentos: [
        { forma: "PIX", valorCentavos: 15000 },
        { forma: "Dinheiro", valorCentavos: 8000 },
        { forma: "Crédito 3x", valorCentavos: 30000 },
        { forma: "Dinheiro", valorCentavos: 2000 },
        { forma: "Vale-troca", valorCentavos: 5000, vale: true },
      ],
      reembolsos: [{ forma: "Dinheiro", valorCentavos: 3000 }],
      vendas: 4,
      aberturaCentavos: 10000,
      retiradasCentavos: 1500,
    });
    expect(r.recebidoCentavos).toBe(55000);
    expect(r.devolvidoCentavos).toBe(3000);
    expect(r.valeUsadoCentavos).toBe(5000);
    // 100 de troco + 100 recebidos − 30 devolvidos − 15 retirados = 155
    expect(r.esperadoDinheiroCentavos).toBe(15500);
    expect(r.formas.map((f) => [f.forma, f.liquidoCentavos])).toEqual([["Crédito 3x", 30000], ["PIX", 15000], ["Dinheiro", 7000]]);
  });

  it("dia sem movimento: esperado é o troco inicial menos as retiradas", () => {
    expect(resumirCaixa({ pagamentos: [], reembolsos: [], vendas: 0, aberturaCentavos: 5000, retiradasCentavos: 0 }).esperadoDinheiroCentavos).toBe(5000);
  });
});
