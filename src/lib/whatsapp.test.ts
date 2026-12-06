import { describe, expect, it } from "vitest";
import { combinaBusca, normalizarBusca } from "./texto";
import { formatarTelefone, linkWhatsApp, telefoneInternacional } from "./whatsapp";

describe("telefoneInternacional", () => {
  it.each([
    ["(31) 99999-8888", "5531999998888"],
    ["31999998888", "5531999998888"],
    ["+55 31 99999-8888", "5531999998888"],
    ["0 31 99999 8888", "5531999998888"],
    ["005531999998888", "5531999998888"],
    ["(31) 3333-4444", "553133334444"],
  ])("%s → %s", (entrada, saida) => expect(telefoneInternacional(entrada)).toBe(saida));

  it.each([[""], [null], ["99999-8888"], ["(31) 89999-8888"], ["+1 415 555 0100"], ["(00) 99999-8888"], ["123"]])("recusa %s", (entrada) => {
    expect(telefoneInternacional(entrada)).toBeNull();
  });
});

describe("linkWhatsApp", () => {
  it("monta o link com mensagem codificada e não envia nada sozinho", () => {
    expect(linkWhatsApp("31 99999-8888", "Oi, Ana! Chegou peça nova")).toBe("https://wa.me/5531999998888?text=Oi%2C%20Ana!%20Chegou%20pe%C3%A7a%20nova");
    expect(linkWhatsApp("31 99999-8888")).toBe("https://wa.me/5531999998888");
    expect(linkWhatsApp("abc")).toBeNull();
  });
  it("formata para mostrar", () => {
    expect(formatarTelefone("5531999998888")).toBe("(31) 99999-8888");
    expect(formatarTelefone("3133334444")).toBe("(31) 3333-4444");
    expect(formatarTelefone("123")).toBe("123");
  });
});

describe("busca sem acento", () => {
  it("ignora acentos, maiúsculas e ordem das palavras", () => {
    expect(normalizarBusca("  Vestído LONGO ")).toBe("vestido longo");
    expect(combinaBusca("longo vestido", ["Vestido Longo Linho", "VES-01"])).toBe(true);
    expect(combinaBusca("ves-01", ["Vestido", "VES-01"])).toBe(true);
    expect(combinaBusca("saia", ["Vestido", "VES-01"])).toBe(false);
    expect(combinaBusca("", ["x"])).toBe(true);
  });
});
