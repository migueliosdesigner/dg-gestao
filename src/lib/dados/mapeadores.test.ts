import { describe, expect, it } from "vitest";
import { configuracaoDeLinha, escolherPadrao, produtoParaPrecificar } from "./mapeadores";

describe("mapeadores", () => {
  it("configuração: numeric e bigint viram number", () => {
    const c = configuracaoDeLinha({
      owner_id: "x",
      nome_loja: "DG",
      faturamento_referencia_centavos: 2000000,
      fonte_faturamento: "informado",
      metodo_rateio: "valor_por_peca",
      pecas_previstas_mes: 200,
      valor_fixo_por_peca_centavos: null,
      margem_padrao: 0.2,
      tolerancia_margem: 0.05,
      aliquota_imposto_venda: 0.06,
      atualizado_em: "",
    });
    expect(c).toEqual({
      faturamentoReferenciaCentavos: 2000000,
      metodoRateio: "valor_por_peca",
      pecasPrevistasMes: 200,
      valorFixoPorPecaCentavos: null,
      margemPadrao: 0.2,
      toleranciaMargem: 0.05,
      aliquotaImpostoVenda: 0.06,
    });
    expect(configuracaoDeLinha(null)).toBeNull();
  });

  it("produto sem custo e sem margem própria", () => {
    expect(
      produtoParaPrecificar({
        custo_aquisicao_centavos: null,
        frete_rateado_centavos: 0,
        embalagem_centavos: 0,
        outros_custos_centavos: 0,
        margem_desejada: null,
        preco_praticado_centavos: 4990,
      }),
    ).toMatchObject({ custoAquisicaoCentavos: null, margemDesejada: null, precoPraticadoCentavos: 4990 });
  });

  it("padrão ignora inativos", () => {
    const lista = [
      { nome: "A", padrao_precificacao: true, ativa: false },
      { nome: "B", padrao_precificacao: true, ativa: true },
    ];
    expect(escolherPadrao(lista, (x) => x.ativa)?.nome).toBe("B");
    expect(escolherPadrao([], () => true)).toBeNull();
  });
});
