import { describe, expect, it } from "vitest";
import {
  CONFIGURACAO_PADRAO,
  calcularPedido,
  calcularPrecificacao,
  montarContextoLoja,
  precificarProduto,
  rateioFixo,
  type ConfiguracaoLoja,
} from "./index";

const camiseta = {
  custoAquisicaoCentavos: 2500,
  freteRateadoCentavos: 200,
  embalagemCentavos: 150,
  outrosCustosCentavos: 0,
  margemDesejada: null,
  precoPraticadoCentavos: 4990,
};

const config: ConfiguracaoLoja = {
  ...CONFIGURACAO_PADRAO,
  faturamentoReferenciaCentavos: 2000000,
  aliquotaImpostoVenda: 0.06,
};

describe("taxa fixa por venda (entra em CD)", () => {
  it("CD = 28,50 + 0,40 = 28,90 e sugerido = 28,90 / 0,555 → R$ 52,07", () => {
    const r = calcularPrecificacao({
      custos: { custoAquisicaoCentavos: 2500, freteRateadoCentavos: 200, embalagemCentavos: 150, taxaFixaVendaCentavos: 40 },
      dv: 0.095,
      rf: 0.15,
      margemDesejada: 0.2,
      precoPraticadoCentavos: 4990,
    });
    expect(r.centavos.custosDiretos).toBe(2890);
    expect(r.centavos.precoSugerido).toBe(5207);
    // lucro = 49,90 − 28,90 − 4,7405 − 7,485 = 8,7745
    expect(r.exato.lucroEstimado!.toString()).toBe("877.45");
  });
});

describe("valor por peça editável", () => {
  it("valor digitado substitui o cálculo fixas ÷ peças", () => {
    const r = rateioFixo({
      metodo: "valor_por_peca",
      despesasFixasMensaisCentavos: 300000,
      pecasPrevistasMes: 200, // calculado seria 15,00
      valorPorPecaManualCentavos: 1200,
    });
    expect(r.valorPorPecaCentavos!.toNumber()).toBe(1200);
    expect(r.rf!.toNumber()).toBe(0);
    expect(r.manual).toBe(true);
  });

  it("valor digitado vale mesmo sem peças previstas", () => {
    const r = rateioFixo({ metodo: "valor_por_peca", despesasFixasMensaisCentavos: 300000, valorPorPecaManualCentavos: 1200 });
    expect(r.valorPorPecaCentavos!.toNumber()).toBe(1200);
  });

  it("no método percentual, o valor digitado é ignorado", () => {
    const r = rateioFixo({
      metodo: "percentual",
      despesasFixasMensaisCentavos: 300000,
      faturamentoReferenciaCentavos: 2000000,
      valorPorPecaManualCentavos: 1200,
    });
    expect(r.rf!.toNumber()).toBe(0.15);
    expect(r.valorPorPecaCentavos!.toNumber()).toBe(0);
  });

  it("preço com valor por peça digitado: CD = 28,50 + 12,00, sugerido = 40,50 / 0,705 → R$ 57,45", () => {
    const ctx = montarContextoLoja({
      configuracao: { ...config, metodoRateio: "valor_por_peca", valorFixoPorPecaCentavos: 1200 },
      despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
      formaPadrao: { nome: "Crédito 1x", taxaPercentual: 0.035, taxaFixaCentavos: 0 },
      canalPadrao: null,
    });
    const r = precificarProduto(camiseta, ctx);
    expect(r.centavos.custosDiretos).toBe(4050);
    expect(r.centavos.precoSugerido).toBe(5745);
    expect(r.centavos.rateioFixo).toBe(0);
  });
});

describe("contexto da loja", () => {
  it("reproduz o exemplo de referência a partir dos cadastros", () => {
    const ctx = montarContextoLoja({
      configuracao: config,
      despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
      formaPadrao: { nome: "Crédito 1x", taxaPercentual: 0.035, taxaFixaCentavos: 0 },
      canalPadrao: null,
    });
    expect(ctx.dv.toNumber()).toBe(0.095);
    expect(ctx.rateio.rf!.toNumber()).toBe(0.15);
    const r = precificarProduto(camiseta, ctx);
    expect(r.centavos.precoSugerido).toBe(5135);
    expect(r.status).toBe("abaixo_margem");
  });

  it("canal soma taxa e comissão: DV = 6% + 3,5% + 10% + 5% → sugerido = 28,50 / 0,405 → R$ 70,37", () => {
    const ctx = montarContextoLoja({
      configuracao: config,
      despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
      formaPadrao: { nome: "Crédito 1x", taxaPercentual: 0.035, taxaFixaCentavos: 0 },
      canalPadrao: { nome: "Marketplace", taxaPercentual: 0.1, comissaoPercentual: 0.05 },
    });
    expect(ctx.dv.toNumber()).toBe(0.245);
    expect(ctx.taxas.map((t) => t.chave)).toEqual(["imposto", "pagamento", "canal", "comissao"]);
    expect(precificarProduto(camiseta, ctx).centavos.precoSugerido).toBe(7037);
  });

  it("taxa fixa da forma padrão entra no CD de todas as peças", () => {
    const ctx = montarContextoLoja({
      configuracao: config,
      despesas: [],
      formaPadrao: { nome: "Crédito", taxaPercentual: 0, taxaFixaCentavos: 40 },
      canalPadrao: null,
    });
    expect(precificarProduto(camiseta, ctx).centavos.custosDiretos).toBe(2890);
  });

  it("sem configuração salva usa os padrões; sem despesas RF = 0", () => {
    const ctx = montarContextoLoja({ configuracao: null, despesas: [], formaPadrao: null, canalPadrao: null });
    expect(ctx.configuracao.margemPadrao).toBe(0.2);
    expect(ctx.rateio.rf!.toNumber()).toBe(0);
    // 28,50 / 0,80 = 35,625 → R$ 35,63
    expect(precificarProduto(camiseta, ctx).centavos.precoSugerido).toBe(3563);
  });

  it("margem do produto tem prioridade sobre a padrão", () => {
    const ctx = montarContextoLoja({ configuracao: null, despesas: [], formaPadrao: null, canalPadrao: null });
    // 28,50 / 0,70 = 40,714… → R$ 40,71
    expect(precificarProduto({ ...camiseta, margemDesejada: 0.3 }, ctx).centavos.precoSugerido).toBe(4071);
  });

  it("despesas fixas sem faturamento de referência → Dados insuficientes", () => {
    const ctx = montarContextoLoja({
      configuracao: CONFIGURACAO_PADRAO,
      despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
      formaPadrao: null,
      canalPadrao: null,
    });
    expect(ctx.rateio.rf).toBeNull();
    expect(precificarProduto(camiseta, ctx).status).toBe("dados_insuficientes");
  });
});

describe("pedido com valor por peça, taxa fixa e desconto no pedido", () => {
  it("valor fixo por peça entra no rateio e a taxa fixa uma vez por pedido", () => {
    const p = calcularPedido(
      [{ quantidade: 1, precoUnitarioCentavos: 4990, custoUnitarioSnapshotCentavos: 2850, dvSnapshot: 0.095, rfSnapshot: 0, fixoPorPecaSnapshotCentavos: 1500 }],
      { taxaFixaPagamentoCentavos: 40 },
    );
    // variáveis = 4,7405 + 0,40 = 5,1405 · MC = 49,90 − 28,50 − 5,1405 = 16,2595 · rateio = 15,00
    expect(p.centavos.variaveis).toBe(514);
    expect(p.centavos.margemContribuicao).toBe(1626);
    expect(p.centavos.rateioFixo).toBe(1500);
    expect(p.centavos.resultadoEstimado).toBe(126);
  });

  it("desconto no pedido reduz receita, variáveis e rateio %", () => {
    const p = calcularPedido(
      [{ quantidade: 1, precoUnitarioCentavos: 4990, custoUnitarioSnapshotCentavos: 2850, dvSnapshot: 0.095, rfSnapshot: 0.15 }],
      { descontoPedidoCentavos: 490 },
    );
    // receita 45,00 · variáveis 4,275 · MC 12,225 → 12,23 · rateio 6,75 · resultado 5,475 → 5,48
    expect(p.centavos.receita).toBe(4500);
    expect(p.centavos.margemContribuicao).toBe(1223);
    expect(p.centavos.rateioFixo).toBe(675);
    expect(p.centavos.resultadoEstimado).toBe(548);
  });
});
