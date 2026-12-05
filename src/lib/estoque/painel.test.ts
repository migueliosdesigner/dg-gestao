import { describe, expect, it } from "vitest";
import { compararTamanhos, montarPainelEstoque, rotuloVariante, type ProdutoEstoqueEntrada, type VarianteEstoqueEntrada } from "./painel";

const prod = (o: Partial<ProdutoEstoqueEntrada> = {}): ProdutoEstoqueEntrada => ({
  id: "p1", sku: "VES-01", nome: "Vestido Linho", categoria: "Vestidos", foto: null, ativo: true, custoCentavos: 10000, precoCentavos: 29900, ...o,
});
const vari = (o: Partial<VarianteEstoqueEntrada>): VarianteEstoqueEntrada => ({
  variante_id: "v1", produto_id: "p1", sku: "VES-01-P", tamanho: "P", cor: "Areia", estoque_minimo: 2, saldo: 5, ativo: true, ...o,
});

describe("rotuloVariante", () => {
  it("cor · tamanho, ou SKU sem grade", () => {
    expect(rotuloVariante({ cor: "Areia", tamanho: "P", sku: "x" })).toBe("Areia · P");
    expect(rotuloVariante({ cor: null, tamanho: " ", sku: "VES-01" })).toBe("VES-01");
  });
});

describe("montarPainelEstoque", () => {
  it("soma por peça, situação pior entre variantes e valores à mão", () => {
    // P: saldo 5 (mín 2) ok; M: saldo 2 (mín 2) repor; G: saldo -1 sem estoque
    const { pecas, resumo } = montarPainelEstoque(
      [prod()],
      [vari({}), vari({ variante_id: "v2", sku: "VES-01-M", tamanho: "M", saldo: 2 }), vari({ variante_id: "v3", sku: "VES-01-G", tamanho: "G", saldo: -1 })],
      [
        { variante_id: "v1", tipo: "entrada", quantidade: 6 },
        { variante_id: "v1", tipo: "saida", quantidade: -1 },
        { variante_id: "v2", tipo: "devolucao", quantidade: 1 },
        { variante_id: "v3", tipo: "ajuste", quantidade: -3 },
      ],
    );
    const p = pecas[0]!;
    expect(p.saldo).toBe(6);
    expect(p.minimo).toBe(6);
    expect(p.situacao).toBe("sem_estoque");
    expect(p.entradas).toBe(7);
    expect(p.saidas).toBe(1);
    // saldo positivo = 5 + 2 = 7 → custo 7 × 100,00 = 700,00; venda 7 × 299,00 = 2.093,00
    expect(p.valorCustoCentavos).toBe(70000);
    expect(p.valorVendaCentavos).toBe(209300);
    expect(resumo).toEqual({ pecas: 7, valorCustoCentavos: 70000, valorVendaCentavos: 209300, variantesRepor: 1, variantesSemEstoque: 1, semCusto: 0 });
  });

  it("ignora variantes inativas e produtos sem variante; inativo aparece mas não soma", () => {
    const { pecas, resumo } = montarPainelEstoque(
      [prod(), prod({ id: "p2", sku: "B", ativo: false }), prod({ id: "p3", sku: "C" })],
      [vari({ ativo: false }), vari({ variante_id: "v9", produto_id: "p2", saldo: 3 })],
      [],
    );
    expect(pecas.map((p) => p.id)).toEqual(["p2"]);
    expect(resumo.pecas).toBe(0);
  });

  it("conta peça sem custo cadastrado", () => {
    const { resumo } = montarPainelEstoque([prod({ custoCentavos: null })], [vari({})], []);
    expect(resumo.semCusto).toBe(1);
    expect(resumo.valorCustoCentavos).toBe(0);
  });
});

describe("compararTamanhos", () => {
  it("letras na ordem da loja, depois números", () => {
    expect(["G", "38", "P", "GG", "36", "M", "PP"].sort(compararTamanhos)).toEqual(["PP", "P", "M", "G", "GG", "36", "38"]);
  });
});
