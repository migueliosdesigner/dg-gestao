import { describe, expect, it } from "vitest";
import { CONFIGURACAO_PADRAO, montarContextoLoja, type ConfiguracaoLoja } from "@/lib/financeiro";
import { arredondarPreco, gerarRelatorioImpacto, proporReajuste, type ProdutoRecalculo } from "./index";

const camiseta: ProdutoRecalculo = {
  id: "p1",
  sku: "CAM-01",
  nome: "Camiseta",
  custoAquisicaoCentavos: 2500,
  freteRateadoCentavos: 200,
  embalagemCentavos: 150,
  outrosCustosCentavos: 0,
  margemDesejada: null,
  precoPraticadoCentavos: 4990,
};
const semCusto: ProdutoRecalculo = { ...camiseta, id: "p2", sku: "X", nome: "Sem custo", custoAquisicaoCentavos: null };

const contexto = (imposto: number) => {
  const configuracao: ConfiguracaoLoja = { ...CONFIGURACAO_PADRAO, faturamentoReferenciaCentavos: 2000000, aliquotaImpostoVenda: imposto };
  return montarContextoLoja({
    configuracao,
    despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
    formaPadrao: { nome: "Crédito 1x", taxaPercentual: 0.035, taxaFixaCentavos: 0 },
    canalPadrao: null,
  });
};

describe("relatório de impacto", () => {
  it("imposto 6% → 8%: sugerido 51,35 → 28,50 / 0,535 = 53,27 (+3,74%)", () => {
    const linhas = gerarRelatorioImpacto([camiseta, semCusto], contexto(0.06), contexto(0.08));
    expect(linhas).toHaveLength(1); // o produto sem custo não muda (continua sem sugerido)
    const [l] = linhas;
    expect(l!.sugerido_antes).toBe(5135);
    expect(l!.sugerido_depois).toBe(5327);
    expect(l!.dif_pct).toBeCloseTo(0.037383, 6);
    expect(l!.status_antes).toBe("abaixo_margem");
    expect(l!.status_depois).toBe("abaixo_margem");
    expect(l!.preco_proposto).toBe(5327);
    expect(l!.preco_praticado).toBe(4990);
  });

  it("sem mudança, relatório vazio", () => {
    expect(gerarRelatorioImpacto([camiseta], contexto(0.06), contexto(0.06))).toEqual([]);
  });
});

describe("arredondarPreco (sempre para cima)", () => {
  it.each([
    [5190, "final_90", 5190],
    [5191, "final_90", 5290],
    [5100, "final_90", 5190],
    [100, "final_90", 190],
    [5101, "inteiro", 5200],
    [5100, "inteiro", 5100],
    [5137, "centavos", 5137],
  ] as const)("%d (%s) → %d", (v, modo, esperado) => expect(arredondarPreco(v, modo)).toBe(esperado));
});

describe("reajuste em lote", () => {
  const ctx = contexto(0.06);

  it("+10% sobre 49,90 = 54,89 → final ,90 = 54,90", () => {
    const [p] = proporReajuste([camiseta], ctx, { tipo: "percentual", percentual: 0.1 }, "final_90");
    expect(p!.preco_novo).toBe(5490);
    expect(p!.preco_atual).toBe(4990);
  });

  it("aplicar sugerido arredonda para cima ao centavo (51,3513… → 51,36) para não ficar abaixo da margem", () => {
    const [p] = proporReajuste([camiseta], ctx, { tipo: "sugerido" }, "centavos");
    expect(p!.preco_novo).toBe(5136);
    expect(p!.status_novo).toBe("dentro_margem");
  });

  it("sugerido com final ,90 → 51,90: lucro 10,6845 → R$ 10,68, Dentro da margem", () => {
    const [p] = proporReajuste([camiseta], ctx, { tipo: "sugerido" }, "final_90");
    expect(p!.preco_novo).toBe(5190);
    expect(p!.lucro_novo).toBe(1068);
    expect(p!.status_novo).toBe("dentro_margem");
    expect(p!.status_atual).toBe("abaixo_margem");
  });

  it("preço fixo para todos", () => {
    const [p] = proporReajuste([camiseta], ctx, { tipo: "preco", precoCentavos: 3990 }, "centavos");
    expect(p!.preco_novo).toBe(3990);
  });

  it("produto sem custo ou sem preço recebe aviso, não um preço inventado", () => {
    const [a] = proporReajuste([semCusto], ctx, { tipo: "sugerido" }, "final_90");
    expect(a!.preco_novo).toBeNull();
    expect(a!.aviso).toMatch(/Sem preço sugerido/);
    const [b] = proporReajuste([{ ...camiseta, precoPraticadoCentavos: null }], ctx, { tipo: "percentual", percentual: 0.1 }, "centavos");
    expect(b!.preco_novo).toBeNull();
    expect(b!.aviso).toMatch(/Sem preço praticado/);
  });

  it("redução que zera o preço é recusada", () => {
    const [p] = proporReajuste([camiseta], ctx, { tipo: "percentual", percentual: -1 }, "centavos");
    expect(p!.preco_novo).toBeNull();
  });
});
