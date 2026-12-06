import { describe, expect, it } from "vitest";
import { aceitaParcelas, planejarPagamento, type FormaPagamento } from "./pagamentos";

const formas: FormaPagamento[] = [
  { id: "pix", nome: "PIX", taxa: 0, taxaFixaCentavos: 0 },
  { id: "cred", nome: "Crédito 3x", taxa: 0.04, taxaFixaCentavos: 50 },
  { id: "din", nome: "Dinheiro", taxa: 0, taxaFixaCentavos: 0 },
];

describe("planejarPagamento", () => {
  it("uma forma só: tudo nela, com a taxa dela", () => {
    const p = planejarPagamento({ totalCentavos: 20000, formas, principal: { formaId: "cred", parcelas: 3 }, extras: [] });
    expect(p.pagamentos).toEqual([{ forma_pagamento_id: "cred", valor_centavos: 20000, parcelas: 3 }]);
    expect(p.taxa).toBe(0.04);
    expect(p.taxaFixaCentavos).toBe(50);
    expect(p.erro).toBeNull();
  });

  it("dividido: R$ 50 no PIX e o restante (R$ 150) no crédito → taxa 3%", () => {
    // (5000 × 0 + 15000 × 0,04) ÷ 20000 = 0,03
    const p = planejarPagamento({ totalCentavos: 20000, formas, principal: { formaId: "cred", parcelas: 1 }, extras: [{ formaId: "pix", valorCentavos: 5000, parcelas: 1 }] });
    expect(p.restanteCentavos).toBe(15000);
    expect(p.taxa).toBe(0.03);
    expect(p.pagamentos).toHaveLength(2);
  });

  it("vale-troca paga primeiro, até o saldo, sem taxa", () => {
    // Vale de 100 numa compra de 150: 50 no crédito → 5000 × 0,04 ÷ 15000 = 0,013333
    const p = planejarPagamento({ totalCentavos: 15000, formas, principal: { formaId: "cred", parcelas: 1 }, extras: [], vale: { id: "v1", saldoCentavos: 10000 } });
    expect(p.pagamentos).toEqual([
      { devolucao_id: "v1", valor_centavos: 10000, parcelas: 1 },
      { forma_pagamento_id: "cred", valor_centavos: 5000, parcelas: 1 },
    ]);
    expect(p.taxa).toBe(0.013333);
  });

  it("vale maior que a compra: usa só o necessário e não pede forma", () => {
    const p = planejarPagamento({ totalCentavos: 8000, formas, principal: { formaId: null, parcelas: 1 }, extras: [], vale: { id: "v1", saldoCentavos: 10000 } });
    expect(p.valeCentavos).toBe(8000);
    expect(p.restanteCentavos).toBe(0);
    expect(p.erro).toBeNull();
    expect(p.taxa).toBe(0);
  });

  it("partes que passam do total dão erro", () => {
    const p = planejarPagamento({ totalCentavos: 10000, formas, principal: { formaId: "pix", parcelas: 1 }, extras: [{ formaId: "din", valorCentavos: 12000, parcelas: 1 }] });
    expect(p.erro).toMatch(/passam do total/);
  });

  it("sem forma escolhida para o restante dá erro", () => {
    expect(planejarPagamento({ totalCentavos: 10000, formas, principal: { formaId: null, parcelas: 1 }, extras: [] }).erro).toMatch(/Escolha a forma/);
  });
});

it("só crédito parcela", () => {
  expect(aceitaParcelas("Crédito 3x")).toBe(true);
  expect(aceitaParcelas("Cartão de credito")).toBe(true);
  expect(aceitaParcelas("Débito")).toBe(false);
});
