import { describe, expect, it } from "vitest";
import { totalDevolvido, valorDevolvido } from "./devolucoes";

const itens = [
  { id: "a", quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 0 },
  { id: "b", quantidade: 1, preco_unitario_centavos: 10000, desconto_centavos: 0 },
];

describe("valorDevolvido", () => {
  it("reparte o desconto do pedido: 300 com 30 de desconto → cada peça vale 90", () => {
    expect(valorDevolvido(itens, 3000, "a", 1)).toBe(9000);
    expect(valorDevolvido(itens, 3000, "b", 1)).toBe(9000);
    expect(totalDevolvido(itens, 3000, [{ itemId: "a", quantidade: 2 }, { itemId: "b", quantidade: 1 }])).toBe(27000);
  });

  it("desconto do item fica com o item", () => {
    // a: 2 × 100 − 20 = 180 → 1 peça = 90
    expect(valorDevolvido([{ ...itens[0]!, desconto_centavos: 2000 }, itens[1]!], 0, "a", 1)).toBe(9000);
  });

  it("arredonda meio centavo para cima: 3 peças por 100 com 1 centavo de desconto", () => {
    // líquido 29999 → 1 peça = 9999,67 → 10000
    expect(valorDevolvido([{ id: "x", quantidade: 3, preco_unitario_centavos: 10000, desconto_centavos: 1 }], 0, "x", 1)).toBe(10000);
  });

  it("item inexistente ou quantidade zero vale zero", () => {
    expect(valorDevolvido(itens, 0, "z", 1)).toBe(0);
    expect(valorDevolvido(itens, 0, "a", 0)).toBe(0);
  });
});
