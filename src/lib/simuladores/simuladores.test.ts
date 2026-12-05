import { describe, expect, it } from "vitest";
import type { ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { compararMeios, contextoAlterado, precoComDesconto, simularCusto, simularDesconto, simularLoja, simularPeca, type PecaSimulada } from "./simuladores";

// CD = 5.000 + 500 + 300 + 200 = 6.000 · DV 10% · RF 10% · M 20% · P 150,00
const peca: PecaSimulada = { custoCompraCentavos: 5000, freteCentavos: 500, embalagemCentavos: 300, outrosCentavos: 200, precoCentavos: 15000, margemDesejada: 0.2 };
const params = { dv: 0.1, rf: 0.1, valorPorPecaCentavos: 0, taxaFixaVendaCentavos: 0, tolerancia: 0.05 };

describe("simulador de peça e desconto", () => {
  it("preço por margem: 6.000 ÷ (1 − 0,1 − 0,1 − 0,2) = 100,00; mínimo 6.000 ÷ 0,8 = 75,00", () => {
    const r = simularPeca(peca, params);
    expect(r.centavos).toMatchObject({ custosDiretos: 6000, precoSugerido: 10000, precoMinimo: 7500, lucroEstimado: 6000 });
    expect(r.razoes.margemLucro).toBeCloseTo(0.4, 12);
  });

  it("20% de desconto em 150,00: preço 120,00, lucro 36,00 (30%); máximos 33,33% e 50%", () => {
    const s = simularDesconto(peca, params, 0.2)!;
    expect(s.precoFinalCentavos).toBe(12000);
    expect(s.comDesconto.centavos.lucroEstimado).toBe(3600);
    expect(s.comDesconto.razoes.margemLucro).toBeCloseTo(0.3, 12);
    expect(s.comDesconto.status).toBe("acima_margem");
    expect(s.descontoMaximoMargem).toBeCloseTo(1 / 3, 12);
    expect(s.descontoMaximoSemPrejuizo).toBeCloseTo(0.5, 12);
    expect(simularDesconto({ ...peca, precoCentavos: null }, params, 0.1)).toBeNull();
  });

  it("arredonda o preço com desconto meio para cima", () => {
    expect(precoComDesconto(9999, 0.15)).toBe(8499);
    expect(precoComDesconto(10001, 0.5)).toBe(5001);
  });

  it("aumento de custo: compra 50 → 70 tira 20,00 do lucro e pede preço de 133,33", () => {
    const s = simularCusto(peca, params, 7000);
    expect(s.depois.centavos.lucroEstimado).toBe(4000);
    expect(s.variacaoLucroCentavos).toBe(-2000);
    expect(s.depois.centavos.precoSugerido).toBe(13333);
  });
});

describe("meios de pagamento", () => {
  it("compara forma × canal com imposto de 5%, ordenado pelo lucro", () => {
    const linhas = compararMeios(
      peca,
      { rf: 0.1, valorPorPecaCentavos: 0, tolerancia: 0.05, aliquotaImposto: 0.05 },
      [{ nome: "Pix", taxaPercentual: 0, taxaFixaCentavos: 0 }, { nome: "Crédito", taxaPercentual: 0.04, taxaFixaCentavos: 40 }],
      [{ nome: "Loja", taxaPercentual: 0, comissaoPercentual: 0 }, { nome: "Insta", taxaPercentual: 0.02, comissaoPercentual: 0.03 }],
    );
    expect(linhas.map((l) => [l.forma, l.canal, l.taxasCentavos, l.liquidoCentavos, l.lucroCentavos])).toEqual([
      ["Pix", "Loja", 0, 15000, 6750],
      ["Crédito", "Loja", 640, 14360, 6110],
      ["Pix", "Insta", 750, 14250, 6000],
      ["Crédito", "Insta", 1390, 13610, 5360],
    ]);
  });
});

describe("mudança na loja inteira", () => {
  const base: ContextoLojaEntrada = {
    configuracao: { faturamentoReferenciaCentavos: 1000000, metodoRateio: "percentual", pecasPrevistasMes: null, valorFixoPorPecaCentavos: null, margemPadrao: 0.2, toleranciaMargem: 0.05, aliquotaImpostoVenda: 0 },
    despesas: [{ valorCentavos: 100000, periodicidade: "mensal", tipo: "fixa" }],
    formaPadrao: null,
    canalPadrao: null,
  };
  const produto = { freteRateadoCentavos: 0, embalagemCentavos: 0, outrosCustosCentavos: 0, margemDesejada: null };
  const produtos = [
    { ...produto, id: "1", nome: "Vestido", sku: "V", custoAquisicaoCentavos: 6000, precoPraticadoCentavos: 15000 },
    { ...produto, id: "2", nome: "Blusa", sku: "B", custoAquisicaoCentavos: 6000, precoPraticadoCentavos: 9000 },
  ];

  it("despesas fixas dobram (RF 10% → 20%) e taxa sobe 5 p.p.: a blusa cai para abaixo da margem", () => {
    const r = simularLoja(produtos, base, { despesasFixasMensaisCentavos: 200000, taxaExtra: 0.05 });
    expect(r.linhas.map((l) => [l.antes.centavos.lucroEstimado, l.depois.centavos.lucroEstimado])).toEqual([[7500, 5250], [2100, 750]]);
    expect(r.linhas.map((l) => [l.antes.status, l.depois.status])).toEqual([["acima_margem", "acima_margem"], ["dentro_margem", "abaixo_margem"]]);
    expect(r).toMatchObject({ lucroTotalAntes: 9600, lucroTotalDepois: 6000, pioram: 1 });
    expect(r.contagem.abaixo_margem).toEqual({ antes: 0, depois: 1 });
  });

  it("imposto novo entra nas taxas variáveis; sem alteração o contexto não muda", () => {
    expect(contextoAlterado(base, { aliquotaImposto: 0.06, taxaExtra: 0.05 }).dv.toNumber()).toBeCloseTo(0.11, 12);
    const igual = simularLoja(produtos, base, {});
    expect(igual.lucroTotalAntes).toBe(igual.lucroTotalDepois);
    expect(igual.pioram).toBe(0);
  });
});
