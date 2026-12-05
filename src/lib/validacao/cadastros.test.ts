import { describe, expect, it } from "vitest";
import { esquemaConfiguracoes, esquemaDespesa, esquemaFormaPagamento, esquemaFornecedor, esquemaProduto } from "./cadastros";

describe("esquemaConfiguracoes", () => {
  const base = {
    nome_loja: "Dany Gontijo Concept",
    faturamento_referencia_centavos: "20.000,00",
    metodo_rateio: "percentual",
    pecas_previstas_mes: "",
    valor_fixo_por_peca_centavos: "",
    margem_padrao: "20",
    tolerancia_margem: "5",
    aliquota_imposto_venda: "6",
  };

  it("converte reais e percentuais", () => {
    const r = esquemaConfiguracoes.parse(base);
    expect(r.faturamento_referencia_centavos).toBe(2000000);
    expect(r.margem_padrao).toBe(0.2);
    expect(r.aliquota_imposto_venda).toBe(0.06);
    expect(r.pecas_previstas_mes).toBeNull();
  });

  it("valor por peça exige peças previstas ou valor digitado", () => {
    const r = esquemaConfiguracoes.safeParse({ ...base, metodo_rateio: "valor_por_peca" });
    expect(r.success).toBe(false);
    expect(esquemaConfiguracoes.safeParse({ ...base, metodo_rateio: "valor_por_peca", valor_fixo_por_peca_centavos: "12,00" }).success).toBe(true);
    expect(esquemaConfiguracoes.safeParse({ ...base, metodo_rateio: "valor_por_peca", pecas_previstas_mes: "200" }).success).toBe(true);
  });

  it("recusa margem de 100% ou mais e valores inválidos", () => {
    expect(esquemaConfiguracoes.safeParse({ ...base, margem_padrao: "100" }).success).toBe(false);
    expect(esquemaConfiguracoes.safeParse({ ...base, faturamento_referencia_centavos: "abc" }).success).toBe(false);
    expect(esquemaConfiguracoes.safeParse({ ...base, pecas_previstas_mes: "0", metodo_rateio: "valor_por_peca" }).success).toBe(false);
  });
});

describe("esquemaDespesa", () => {
  it("valor obrigatório e checkbox 'on'", () => {
    const r = esquemaDespesa.parse({ descricao: "Aluguel", valor_centavos: "3.000,00", periodicidade: "mensal", ativa: "on" });
    expect(r).toMatchObject({ valor_centavos: 300000, ativa: true, tipo: "fixa", categoria_id: null, id: null });
    expect(esquemaDespesa.safeParse({ descricao: "Aluguel", valor_centavos: "", periodicidade: "mensal" }).success).toBe(false);
    expect(esquemaDespesa.safeParse({ descricao: "Aluguel", valor_centavos: "-10", periodicidade: "mensal" }).success).toBe(false);
  });
});

describe("esquemaFormaPagamento", () => {
  it("taxa fixa vazia vira 0; taxa % obrigatória", () => {
    expect(esquemaFormaPagamento.parse({ nome: "PIX", taxa_percentual: "0" })).toMatchObject({ taxa_percentual: 0, taxa_fixa_centavos: 0, padrao_precificacao: false });
    expect(esquemaFormaPagamento.safeParse({ nome: "PIX", taxa_percentual: "" }).success).toBe(false);
  });
});

describe("esquemaFornecedor", () => {
  it("UF em maiúsculas e e-mail validado", () => {
    expect(esquemaFornecedor.parse({ nome: "Tecidos BH", uf: "mg", email: "" })).toMatchObject({ uf: "MG", email: null });
    expect(esquemaFornecedor.safeParse({ nome: "X", email: "sem-arroba" }).success).toBe(false);
    expect(esquemaFornecedor.safeParse({ nome: "X", uf: "Minas" }).success).toBe(false);
  });
});

describe("esquemaProduto", () => {
  const base = {
    sku: "VES-01",
    nome: "Vestido Midi",
    custo_aquisicao_centavos: "138,00",
    frete_rateado_centavos: "",
    preco_praticado_centavos: "429,00",
    margem_desejada: "",
    ativo: true,
    variantes: [{ sku: "VES-01-P", tamanho: "P" }],
  };

  it("campos opcionais vazios: margem null (usa a padrão), custos extras 0", () => {
    const r = esquemaProduto.parse(base);
    expect(r).toMatchObject({ custo_aquisicao_centavos: 13800, frete_rateado_centavos: 0, margem_desejada: null, preco_praticado_centavos: 42900 });
    expect(r.variantes[0]).toMatchObject({ sku: "VES-01-P", estoque_minimo: 0, ativo: true });
  });

  it("precisa de variante, sem SKU repetido, e preço maior que zero", () => {
    expect(esquemaProduto.safeParse({ ...base, variantes: [] }).success).toBe(false);
    const dup = esquemaProduto.safeParse({ ...base, variantes: [{ sku: "A" }, { sku: "a" }] });
    expect(dup.success).toBe(false);
    expect(dup.error?.issues[0]?.path).toEqual(["variantes", 1, "sku"]);
    expect(esquemaProduto.safeParse({ ...base, preco_praticado_centavos: "0" }).success).toBe(false);
  });
});
