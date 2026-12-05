import { describe, expect, it } from "vitest";
import {
  calcularPrecificacao,
  despesasFixasMensais,
  despesasVariaveis,
  margemContribuicaoPonderada,
  pontoEquilibrio,
  rateioFixo,
  type PrecificacaoEntrada,
} from "./index";

/**
 * Exemplo de referência de docs/FORMULAS.md (valores conferidos à mão).
 * Camiseta: aquisição 25,00 · frete 2,00 · embalagem 1,50 → CD = 28,50
 * Imposto 6% + cartão 3,5% → DV = 0,095 · fixas 3.000 ÷ faturamento 20.000 → RF = 0,15
 * M = 0,20 · P = 49,90
 */
function camiseta(sobrescrever: Partial<PrecificacaoEntrada> = {}): PrecificacaoEntrada {
  const { dv } = despesasVariaveis([
    { chave: "imposto", origem: "configuracoes", percentual: 0.06 },
    { chave: "cartao", origem: "forma_pagamento:Crédito 1x", percentual: 0.035 },
  ]);
  const { rf } = rateioFixo({
    metodo: "percentual",
    despesasFixasMensaisCentavos: 300000,
    faturamentoReferenciaCentavos: 2000000,
  });
  return {
    custos: { custoAquisicaoCentavos: 2500, freteRateadoCentavos: 200, embalagemCentavos: 150, outrosCustosCentavos: 0 },
    dv,
    rf,
    margemDesejada: 0.2,
    precoPraticadoCentavos: 4990,
    ...sobrescrever,
  };
}

describe("exemplo de referência (FORMULAS.md)", () => {
  const r = calcularPrecificacao(camiseta());

  it("monta CD, DV e RF", () => {
    expect(r.centavos.custosDiretos).toBe(2850);
    expect(r.exato.dv.toNumber()).toBe(0.095);
    expect(r.exato.rf!.toNumber()).toBe(0.15);
  });

  it("preço sugerido = 28,50 / 0,555 = 51,35135… → R$ 51,35", () => {
    expect(r.exato.precoSugerido!.toFixed(5)).toBe("5135.13514");
    expect(r.centavos.precoSugerido).toBe(5135);
  });

  it("preço mínimo = 28,50 / 0,755 → R$ 37,75", () => {
    expect(r.centavos.precoMinimo).toBe(3775);
  });

  it("piso de contribuição = 28,50 / 0,905 → R$ 31,49", () => {
    expect(r.centavos.pisoContribuicao).toBe(3149);
  });

  it("markup 1,750877… (75,09%)", () => {
    expect(r.razoes.markupMultiplicador).toBeCloseTo(1.750877, 6);
    expect(r.razoes.markupPercentual).toBeCloseTo(0.750877, 6);
  });

  it("despesas variáveis = 49,90 × 0,095 = 4,7405 → R$ 4,74", () => {
    expect(r.exato.despesasVariaveis!.toString()).toBe("474.05");
    expect(r.centavos.despesasVariaveis).toBe(474);
  });

  it("margem de contribuição = 16,6595 → R$ 16,66 (33,39%)", () => {
    expect(r.exato.margemContribuicao!.toString()).toBe("1665.95");
    expect(r.centavos.margemContribuicao).toBe(1666);
    expect(r.razoes.margemContribuicao).toBeCloseTo(0.333858, 6);
  });

  it("rateio fixo = 7,485 → R$ 7,49 (meio para cima)", () => {
    expect(r.exato.rateioFixo!.toString()).toBe("748.5");
    expect(r.centavos.rateioFixo).toBe(749);
  });

  it("lucro estimado = 9,1745 → R$ 9,17 (arredondado a partir do exato)", () => {
    expect(r.exato.lucroEstimado!.toString()).toBe("917.45");
    expect(r.centavos.lucroEstimado).toBe(917);
  });

  it("margem de lucro estimada 18,3858% → Abaixo da margem", () => {
    expect(r.razoes.margemLucro).toBeCloseTo(0.183858, 6);
    expect(r.status).toBe("abaixo_margem");
    expect(r.motivos).toEqual([]);
  });

  it("custo máximo de aquisição = 27,6945 − 3,50 = 24,1945 → R$ 24,19", () => {
    expect(r.exato.custoMaximoAquisicao!.toString()).toBe("2419.45");
    expect(r.centavos.custoMaximoAquisicao).toBe(2419);
  });

  it("desconto máximo negativo: o preço já está abaixo do sugerido", () => {
    expect(r.razoes.descontoMaximo).toBeCloseTo(-0.029085, 6);
  });

  it("ponto de equilíbrio (toda venda = esta peça) = 3.000 / 0,333858 → R$ 8.985,86", () => {
    const mc = margemContribuicaoPonderada([
      { receitaCentavos: 4990, margemContribuicaoCentavos: r.exato.margemContribuicao! },
    ]);
    const pe = pontoEquilibrio(300000, mc);
    expect(pe.centavos).toBe(898586);
  });
});

describe("status de rentabilidade (sem taxas e sem rateio, M = 20%, T = 5 p.p.)", () => {
  const comCusto = (cd: number) =>
    calcularPrecificacao({
      custos: { custoAquisicaoCentavos: cd },
      dv: 0,
      rf: 0,
      margemDesejada: 0.2,
      precoPraticadoCentavos: 10000,
    }).status;

  it("lucro negativo → Prejuízo", () => expect(comCusto(10001)).toBe("prejuizo"));
  it("lucro zero → Abaixo da margem (0 <= margem < M)", () => expect(comCusto(10000)).toBe("abaixo_margem"));
  it("margem exatamente M → Dentro", () => expect(comCusto(8000)).toBe("dentro_margem"));
  it("margem exatamente M + T → Dentro", () => expect(comCusto(7500)).toBe("dentro_margem"));
  it("margem acima de M + T → Acima", () => expect(comCusto(7499)).toBe("acima_margem"));
  it("tolerância configurável", () => {
    const r = calcularPrecificacao({
      custos: { custoAquisicaoCentavos: 7000 },
      dv: 0,
      rf: 0,
      margemDesejada: 0.2,
      precoPraticadoCentavos: 10000,
      toleranciaMargem: 0.1,
    });
    expect(r.status).toBe("dentro_margem");
  });
});

describe("dados faltando e denominadores <= 0", () => {
  it("sem preço praticado: calcula sugerido, mas status é Dados insuficientes", () => {
    const r = calcularPrecificacao(camiseta({ precoPraticadoCentavos: null }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.centavos.precoSugerido).toBe(5135);
    expect(r.centavos.lucroEstimado).toBeNull();
    expect(r.razoes.markupMultiplicador).toBeNull();
    expect(r.motivos.join(" ")).toMatch(/Preço praticado não informado/);
  });

  it("preço zero: nada dividido por zero, status Dados insuficientes", () => {
    const r = calcularPrecificacao(camiseta({ precoPraticadoCentavos: 0 }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.razoes.margemLucro).toBeNull();
    expect(r.razoes.descontoMaximo).toBeNull();
    expect(r.motivos.join(" ")).toMatch(/maior que zero/);
  });

  it("sem custo de aquisição: nenhum preço calculado", () => {
    const r = calcularPrecificacao(camiseta({ custos: { custoAquisicaoCentavos: null } }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.centavos.precoSugerido).toBeNull();
    expect(r.centavos.custosDiretos).toBeNull();
    expect(r.centavos.custoMaximoAquisicao).toBeNull();
  });

  it("custo zero: markup não existe (CD é denominador)", () => {
    const r = calcularPrecificacao(camiseta({ custos: { custoAquisicaoCentavos: 0 } }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.razoes.markupMultiplicador).toBeNull();
  });

  it("DV + RF + M >= 100%: sem preço sugerido, mas preço mínimo ainda existe", () => {
    const r = calcularPrecificacao(camiseta({ margemDesejada: 0.755 }));
    expect(r.centavos.precoSugerido).toBeNull();
    expect(r.centavos.custoMaximoAquisicao).toBeNull();
    expect(r.centavos.precoMinimo).toBe(3775);
    expect(r.status).toBe("dados_insuficientes");
    for (const v of Object.values(r.centavos)) expect(v === null || Number.isFinite(v)).toBe(true);
  });

  it("DV + RF >= 100%: sem preço mínimo nem sugerido", () => {
    const r = calcularPrecificacao(camiseta({ rf: 0.905, margemDesejada: 0 }));
    expect(r.centavos.precoMinimo).toBeNull();
    expect(r.centavos.precoSugerido).toBeNull();
    expect(r.centavos.pisoContribuicao).toBe(3149);
  });

  it("DV >= 100%: nenhum preço, nunca Infinity, NaN ou negativo", () => {
    const r = calcularPrecificacao(camiseta({ dv: 1, rf: 0 }));
    expect(r.centavos.pisoContribuicao).toBeNull();
    expect(r.centavos.precoMinimo).toBeNull();
    expect(r.centavos.precoSugerido).toBeNull();
    expect(r.status).toBe("dados_insuficientes");
  });

  it("faturamento de referência zero ou ausente → RF null → Dados insuficientes", () => {
    expect(rateioFixo({ metodo: "percentual", despesasFixasMensaisCentavos: 300000, faturamentoReferenciaCentavos: 0 }).rf).toBeNull();
    expect(rateioFixo({ metodo: "percentual", despesasFixasMensaisCentavos: 300000 }).rf).toBeNull();
    const r = calcularPrecificacao(camiseta({ rf: null }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.centavos.precoSugerido).toBeNull();
    expect(r.centavos.pisoContribuicao).toBe(3149);
    expect(r.motivos.join(" ")).toMatch(/Faturamento de referência/);
  });

  it("sem despesas fixas, RF = 0 mesmo sem faturamento informado", () => {
    expect(rateioFixo({ metodo: "percentual", despesasFixasMensaisCentavos: 0 }).rf!.toNumber()).toBe(0);
  });

  it("ponto de equilíbrio sem margem de contribuição positiva → null", () => {
    expect(pontoEquilibrio(300000, 0).centavos).toBeNull();
    expect(pontoEquilibrio(300000, -0.1).centavos).toBeNull();
    expect(pontoEquilibrio(300000, null).centavos).toBeNull();
    expect(margemContribuicaoPonderada([])).toBeNull();
  });
});

describe("método de rateio 'valor por peça' (exclusivo, sem dupla contagem)", () => {
  const rateio = rateioFixo({ metodo: "valor_por_peca", despesasFixasMensaisCentavos: 300000, pecasPrevistasMes: 200 });

  it("valor por peça = 3.000 / 200 = R$ 15,00 e RF = 0", () => {
    expect(rateio.valorPorPecaCentavos!.toNumber()).toBe(1500);
    expect(rateio.rf!.toNumber()).toBe(0);
  });

  it("o valor por peça entra em CD e não há rateio % sobre o preço", () => {
    const r = calcularPrecificacao(camiseta({ rf: rateio.rf, valorFixoPorPecaCentavos: rateio.valorPorPecaCentavos }));
    expect(r.centavos.custosDiretos).toBe(4350); // 28,50 + 15,00
    expect(r.centavos.rateioFixo).toBe(0);
    // sugerido = 43,50 / (1 − 0,095 − 0 − 0,20) = 61,70212… → R$ 61,70
    expect(r.centavos.precoSugerido).toBe(6170);
    // lucro = 49,90 − 43,50 − 4,7405 = 1,6595 → R$ 1,66 (as fixas são descontadas uma vez só)
    expect(r.exato.lucroEstimado!.toString()).toBe("165.95");
    expect(r.status).toBe("abaixo_margem");
  });

  it("custo máximo desconta o valor por peça junto com os outros custos diretos", () => {
    const r = calcularPrecificacao(camiseta({ rf: rateio.rf, valorFixoPorPecaCentavos: rateio.valorPorPecaCentavos }));
    // 49,90 × 0,705 − (43,50 − 25,00) = 35,1795 − 18,50 = 16,6795 → R$ 16,68
    expect(r.centavos.custoMaximoAquisicao).toBe(1668);
  });

  it("sem peças previstas → Dados insuficientes", () => {
    const semPecas = rateioFixo({ metodo: "valor_por_peca", despesasFixasMensaisCentavos: 300000, pecasPrevistasMes: null });
    expect(semPecas.valorPorPecaCentavos).toBeNull();
    const r = calcularPrecificacao(camiseta({ rf: semPecas.rf, valorFixoPorPecaCentavos: semPecas.valorPorPecaCentavos }));
    expect(r.status).toBe("dados_insuficientes");
    expect(r.centavos.custosDiretos).toBeNull();
  });
});

describe("despesas variáveis: mesma taxa em dois lugares", () => {
  it("soma por chave uma vez só e acusa a duplicidade", () => {
    const r = despesasVariaveis([
      { chave: "imposto", origem: "configuracoes", percentual: 0.06 },
      { chave: "comissao", origem: "produto", percentual: 0.05 },
      { chave: "comissao", origem: "canal:Instagram", percentual: 0.05 },
    ]);
    expect(r.dv.toNumber()).toBe(0.11);
    expect(r.duplicidades).toEqual([{ chave: "comissao", origens: ["produto", "canal:Instagram"] }]);
    expect(r.consideradas).toHaveLength(2);
  });

  it("sem duplicidade, lista vazia", () => {
    expect(despesasVariaveis([]).dv.toNumber()).toBe(0);
    expect(despesasVariaveis([]).duplicidades).toEqual([]);
  });
});

describe("despesas fixas mensais a partir de várias periodicidades", () => {
  it("soma só fixas ativas e deixa a única de fora", () => {
    const total = despesasFixasMensais([
      { valorCentavos: 150000, periodicidade: "mensal" }, // 1.500,00
      { valorCentavos: 120000, periodicidade: "anual" }, // 100,00
      { valorCentavos: 30000, periodicidade: "trimestral" }, // 100,00
      { valorCentavos: 6000, periodicidade: "semanal" }, // 60 × 52 / 12 = 260,00
      { valorCentavos: 999999, periodicidade: "unica" }, // fora
      { valorCentavos: 50000, periodicidade: "mensal", ativa: false }, // inativa
      { valorCentavos: 50000, periodicidade: "mensal", tipo: "variavel" }, // variável
    ]);
    expect(total.toNumber()).toBe(196000);
  });
});
