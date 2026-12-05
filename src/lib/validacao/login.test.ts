import { describe, expect, it } from "vitest";
import { destinoSeguro, esquemaLogin } from "./login";

describe("esquemaLogin", () => {
  it("aceita e-mail e senha, removendo espaços do e-mail", () => {
    expect(esquemaLogin.parse({ email: " dona@loja.com ", senha: "x" })).toEqual({ email: "dona@loja.com", senha: "x" });
  });
  it("recusa e-mail inválido ou vazio e senha vazia", () => {
    expect(esquemaLogin.safeParse({ email: "dona", senha: "x" }).success).toBe(false);
    expect(esquemaLogin.safeParse({ email: "", senha: "x" }).success).toBe(false);
    expect(esquemaLogin.safeParse({ email: "dona@loja.com", senha: "" }).success).toBe(false);
  });
});

describe("destinoSeguro", () => {
  it("mantém caminhos internos", () => expect(destinoSeguro("/produtos")).toBe("/produtos"));
  it.each(["https://site.com", "//site.com", "/\\site.com", "/login", "", null, undefined])("recusa %j", (v) =>
    expect(destinoSeguro(v)).toBe("/dashboard"),
  );
});
