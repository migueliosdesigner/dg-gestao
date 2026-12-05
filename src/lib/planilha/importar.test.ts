import { describe, expect, it } from "vitest";
import { lerPrecificacao, numeroCelula } from "./importar";

// Mesmo formato da aba "Precificação" da planilha original
const CAB = ["Código", "Produto", "Categoria", "Fornecedor", "Custo de compra", "Frete unitário", "Impostos (%)", "Outros custos", "Custo fixo por peça", "Taxa de cartão (%)", "Comissão de venda (%)", "Custo base total", "Margem mínima (%)", "Preço de venda sugerido", "Preço de venda praticado"];
const planilha = (...dados: unknown[][]) => [["PRECIFICAÇÃO DE MERCADORIAS"], ["CUSTOS FIXOS MENSAIS", "Valor mensal", "Peças previstas/mês", "Custo fixo por peça", 3000, 200, 15], CAB, ...dados];

describe("leitura da aba Precificação", () => {
  it("converte reais em centavos (meio para cima) e margem decimal", () => {
    const r = lerPrecificacao(planilha(["P001", "Camiseta", "Mercadoria", "Forn", 25, 2, 0.08, 1.5, null, 0.035, 0.05, null, 0.3, null, 49.9]));
    expect(r.erros).toEqual([]);
    expect(r.produtos).toEqual([
      {
        linha: 4,
        sku: "P001",
        nome: "Camiseta",
        categoria: "Mercadoria",
        fornecedor: "Forn",
        custo_aquisicao_centavos: 2500,
        frete_rateado_centavos: 200,
        outros_custos_centavos: 150,
        margem_desejada: 0.3,
        preco_praticado_centavos: 4990,
      },
    ]);
    expect(r.custosFixos).toEqual({ valorMensalCentavos: 300000, pecasPrevistas: 200 });
    expect(r.avisos.join(" ")).toMatch(/imposto/i);
    expect(r.avisos.join(" ")).toMatch(/Taxa de cartão/);
  });

  it("valor com mais casas: 43,346 → R$ 43,35; 0,005 → 1 centavo", () => {
    const r = lerPrecificacao(planilha(["A", "x", null, null, 43.346, 0.005, null, null, null, null, null, null, null, null, 10]));
    expect(r.produtos[0]!.custo_aquisicao_centavos).toBe(4335);
    expect(r.produtos[0]!.frete_rateado_centavos).toBe(1);
  });

  it("aceita textos em formato brasileiro e margem como 30 ou 30%", () => {
    const r = lerPrecificacao(planilha(["A", "x", null, null, "R$ 1.234,56", null, null, null, null, null, null, null, "30%", null, "2.000,00"], ["B", "y", null, null, 10, null, null, null, null, null, null, null, 25, null, 20]));
    expect(r.produtos[0]!.custo_aquisicao_centavos).toBe(123456);
    expect(r.produtos[0]!.margem_desejada).toBe(0.3);
    expect(r.produtos[0]!.preco_praticado_centavos).toBe(200000);
    expect(r.produtos[1]!.margem_desejada).toBe(0.25);
  });

  it("pula linhas vazias e aponta erros por linha sem inventar valores", () => {
    const r = lerPrecificacao(
      planilha(
        [null, null, null, null, null, null, null, null, "", null, null, "", null, "", null],
        ["", "Sem código", null, null, 10],
        ["C", "Custo ruim", null, null, "abc", null, null, null, null, null, null, null, null, null, 10],
        ["D", "Margem 150%", null, null, 10, null, null, null, null, null, null, null, 150, null, 10],
        ["E", "ok", null, null, 10, null, null, null, null, null, null, null, null, null, 20],
        ["e", "repetido", null, null, 10, null, null, null, null, null, null, null, null, null, 20],
      ),
    );
    expect(r.produtos.map((p) => p.sku)).toEqual(["E"]);
    expect(r.erros.map((e) => [e.linha, e.mensagem])).toEqual([
      [5, "sem código (SKU)"],
      [6, "custo de compra inválido"],
      [7, "margem precisa estar entre 0 e 99,99%"],
      [9, "código repetido (já aparece na linha 8)"],
    ]);
  });

  it("custo vazio vira null (produto fica com Dados insuficientes), não zero", () => {
    const r = lerPrecificacao(planilha(["A", "x", null, null, null, null, null, null, null, null, null, null, null, null, 20]));
    expect(r.produtos[0]!.custo_aquisicao_centavos).toBeNull();
    expect(r.produtos[0]!.margem_desejada).toBeNull();
  });

  it("acha colunas pelo nome mesmo fora de ordem", () => {
    const r = lerPrecificacao([["Produto", "Código", "Preço praticado", "Custo"], ["Blusa", "B1", 89.9, 30]]);
    expect(r.produtos[0]).toMatchObject({ sku: "B1", nome: "Blusa", preco_praticado_centavos: 8990, custo_aquisicao_centavos: 3000 });
    expect(r.custosFixos).toEqual({ valorMensalCentavos: null, pecasPrevistas: null });
  });
});

describe("numeroCelula", () => {
  it.each([
    [49.9, "49.9"],
    ["49,90", "49.9"],
    ["1.234,5", "1234.5"],
    ["", null],
    [null, null],
  ])("%j → %j", (v, esperado) => {
    const r = numeroCelula(v);
    expect(r === null ? null : String(r)).toBe(esperado);
  });
  it("texto não numérico é inválido", () => expect(numeroCelula("abc")).toBe("invalido"));
});
