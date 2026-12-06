import { describe, expect, it } from "vitest";
import { montarPainelEstoque, type ProdutoEstoqueEntrada, type VarianteEstoqueEntrada } from "./painel";
import { sugerirReposicao, textoReposicao } from "./reposicao";

const prod = (o: Partial<ProdutoEstoqueEntrada> = {}): ProdutoEstoqueEntrada => ({
  id: "p1", sku: "VES-01", nome: "Vestido Linho", categoria: null, foto: null, ativo: true, custoCentavos: 11000, custoCompraCentavos: 10000, precoCentavos: 29900, ...o,
});
const vari = (o: Partial<VarianteEstoqueEntrada>): VarianteEstoqueEntrada => ({
  variante_id: "v1", produto_id: "p1", sku: "VES-01-P", tamanho: "P", cor: null, estoque_minimo: 2, saldo: 5, ativo: true, ...o,
});

describe("sugerirReposicao", () => {
  it("alvo = máx(mínimo, ritmo × cobertura); sugere a diferença para o saldo", () => {
    const { pecas } = montarPainelEstoque(
      [prod()],
      [
        vari({ variante_id: "p", tamanho: "P", saldo: 2 }), // 9 saídas em 30 dias → ritmo 0,3/dia × 30 = 9 → sugere 7
        vari({ variante_id: "m", tamanho: "M", saldo: 1 }), // sem saídas → alvo = mínimo 2 → sugere 1
        vari({ variante_id: "g", tamanho: "G", saldo: -1 }), // saldo negativo conta como 0 → sugere 2
        vari({ variante_id: "gg", tamanho: "GG", saldo: 6 }), // já tem mais que o alvo
        vari({ variante_id: "x", tamanho: "XG", saldo: 0, ativo: false }), // inativa fica fora
      ],
      [{ variante_id: "p", tipo: "saida", quantidade: -9 }],
    );
    const l = sugerirReposicao(pecas, { diasHistorico: 30, coberturaDias: 30 });
    expect(l.map((i) => [i.rotulo, i.sugerido])).toEqual([
      ["G", 2],
      ["M", 1],
      ["P", 7],
    ]);
    expect(l.find((i) => i.rotulo === "P")!.custoCentavos).toBe(70000);
  });

  it("peça inativa não entra e o texto agrupa por peça", () => {
    const { pecas } = montarPainelEstoque([prod(), prod({ id: "p2", nome: "Blusa", ativo: false })], [vari({ saldo: 0 }), vari({ variante_id: "b", produto_id: "p2", saldo: 0 })], []);
    const l = sugerirReposicao(pecas, { diasHistorico: 30, coberturaDias: 30 });
    expect(l).toHaveLength(1);
    expect(textoReposicao(l)).toBe("Pedido de reposição (2 peças)\n\n*Vestido Linho*\n• P: 2 pç");
  });
});
