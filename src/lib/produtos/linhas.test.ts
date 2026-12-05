import { describe, expect, it } from "vitest";
import { CONFIGURACAO_PADRAO, montarContextoLoja } from "@/lib/financeiro";
import { numerosProduto, resumirProdutos } from "./linhas";

const ctx = montarContextoLoja({
  configuracao: { ...CONFIGURACAO_PADRAO, faturamentoReferenciaCentavos: 2000000, aliquotaImpostoVenda: 0.06 },
  despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
  formaPadrao: { nome: "Crédito 1x", taxaPercentual: 0.035, taxaFixaCentavos: 0 },
  canalPadrao: null,
});
const camiseta = {
  custoAquisicaoCentavos: 2500,
  freteRateadoCentavos: 200,
  embalagemCentavos: 150,
  outrosCustosCentavos: 0,
  margemDesejada: null,
  precoPraticadoCentavos: 4990,
};

describe("números da tabela de produtos", () => {
  it("camiseta: custo 28,50, encargos 4,7405 + 7,485 = 12,2255 → 12,23, lucro 9,1745 → 9,17", () => {
    const n = numerosProduto(camiseta, ctx);
    expect(n.custoPeca).toBe(2850);
    expect(n.encargos).toBe(1223);
    expect(n.lucro).toBe(917);
    expect(n.sugerido).toBe(5135);
    expect(n.markup).toBeCloseTo(4990 / 2850, 10);
    expect(n.status).toBe("abaixo_margem");
  });

  it("sem custo: tudo vazio e Dados insuficientes", () => {
    const n = numerosProduto({ ...camiseta, custoAquisicaoCentavos: null }, ctx);
    expect(n.custoPeca).toBeNull();
    expect(n.encargos).toBeNull();
    expect(n.status).toBe("dados_insuficientes");
  });

  it("taxa fixa por venda entra nos encargos, não no custo da peça", () => {
    const c2 = montarContextoLoja({ configuracao: null, despesas: [], formaPadrao: { nome: "C", taxaPercentual: 0, taxaFixaCentavos: 40 }, canalPadrao: null });
    const n = numerosProduto(camiseta, c2);
    expect(n.custoPeca).toBe(2850);
    expect(n.encargos).toBe(40);
    expect(n.lucro).toBe(4990 - 2850 - 40);
  });
});

describe("resumo", () => {
  it("médias simples e contagens", () => {
    const a = numerosProduto(camiseta, ctx);
    const b = numerosProduto({ ...camiseta, precoPraticadoCentavos: 6000 }, ctx);
    const c = numerosProduto({ ...camiseta, custoAquisicaoCentavos: null }, ctx);
    const r = resumirProdutos([a, b, c]);
    expect(r.total).toBe(3);
    expect(r.semDados).toBe(1);
    expect(r.abaixoDaMargem).toBe(1);
    expect(r.markupMedio).toBeCloseTo((4990 / 2850 + 6000 / 2850) / 2, 10);
  });

  it("lista vazia: médias nulas", () => {
    expect(resumirProdutos([])).toMatchObject({ markupMedio: null, margemMedia: null, total: 0 });
  });
});
