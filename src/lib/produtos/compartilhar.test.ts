import { expect, it } from "vitest";
import { textoCompartilharPeca } from "./compartilhar";

it("texto da peça com preço, tamanhos em ordem e cores disponíveis", () => {
  const t = textoCompartilharPeca({
    nome: "Vestido Linho",
    precoCentavos: 29900,
    variantes: [
      { tamanho: "G", cor: "Areia", saldo: 1, ativo: true },
      { tamanho: "P", cor: "Areia", saldo: 2, ativo: true },
      { tamanho: "M", cor: "Preto", saldo: 0, ativo: true },
      { tamanho: "GG", cor: "Verde", saldo: 3, ativo: false },
    ],
  });
  expect(t.replace(/\u00a0/g, " ")).toBe("*Vestido Linho*\nR$ 299,00\nTamanhos: P, G\nCores: Areia\n\nDany Gontijo Concept");
});

it("sem estoque: sob encomenda", () => {
  expect(textoCompartilharPeca({ nome: "Blusa", precoCentavos: null, variantes: [] })).toBe("*Blusa*\nSob encomenda\n\nDany Gontijo Concept");
});
