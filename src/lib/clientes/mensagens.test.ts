import { describe, expect, it } from "vitest";
import { aniversarioProximo, diasDesde, mensagensProntas, primeiroNome } from "./mensagens";

describe("mensagens para a cliente", () => {
  it("aniversário nos próximos 7 dias, inclusive virando o ano", () => {
    expect(aniversarioProximo("1990-12-10", "2026-12-06")).toBe(true);
    expect(aniversarioProximo("1990-12-06", "2026-12-06")).toBe(true);
    expect(aniversarioProximo("1990-12-20", "2026-12-06")).toBe(false);
    expect(aniversarioProximo("1990-01-02", "2026-12-28")).toBe(true);
    expect(aniversarioProximo(null, "2026-12-06")).toBe(false);
  });

  it("oferece as mensagens que fazem sentido para a cliente", () => {
    const base = { nome: "Ana Paula Souza", aniversario: null, diasSemComprar: 10, saldoValeCentavos: 0, tamanhos: null, hoje: "2026-12-06" };
    expect(mensagensProntas(base).map((m) => m.chave)).toEqual(["novidades", "agradecimento"]);
    const todas = mensagensProntas({ ...base, aniversario: "1985-12-06", diasSemComprar: 90, saldoValeCentavos: 5000, tamanhos: "M" });
    expect(todas.map((m) => m.chave)).toEqual(["aniversario", "vale", "saudade", "novidades", "agradecimento"]);
    expect(todas[0]!.texto).toContain("Feliz aniversário");
    expect(todas[1]!.texto).toMatch(/R\$\s50,00/);
    expect(todas[3]!.texto).toContain("(M)");
    expect(todas[3]!.texto.startsWith("Oi, Ana!")).toBe(true);
  });

  it("primeiro nome e dias sem comprar", () => {
    expect(primeiroNome("  Maria  Clara ")).toBe("Maria");
    expect(diasDesde("2026-12-01T15:00:00Z", "2026-12-06")).toBe(5);
    // 23h em São Paulo do dia 5 (02h UTC do dia 6) ainda é dia 5
    expect(diasDesde("2026-12-06T02:00:00Z", "2026-12-06")).toBe(1);
    expect(diasDesde(null, "2026-12-06")).toBeNull();
  });
});
