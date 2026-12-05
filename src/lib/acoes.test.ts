import { describe, expect, it } from "vitest";
import { traduzirErroBanco } from "./acoes";

describe("traduzirErroBanco", () => {
  it("SKU duplicado", () => expect(traduzirErroBanco({ code: "23505", message: 'duplicate key value violates unique constraint "produtos_owner_id_sku_key"' })).toMatch(/SKU/));
  it("registro em uso", () => expect(traduzirErroBanco({ code: "23503" })).toMatch(/Desative/));
  it("migration faltando", () => expect(traduzirErroBanco({ code: "PGRST205" })).toMatch(/migrations/));
  it("mensagem das funções do banco vira frase", () =>
    expect(traduzirErroBanco({ code: "P0001", message: "o produto precisa de pelo menos um tamanho/cor (variante)" })).toBe(
      "O produto precisa de pelo menos um tamanho/cor (variante).",
    ));
  it("desconhecido", () => expect(traduzirErroBanco({ code: "XX000" })).toMatch(/Tente de novo/));
});
