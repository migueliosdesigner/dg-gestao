import { describe, expect, it } from "vitest";
import { largurasCode128, PADROES, simbolosCode128B } from "./code128";

describe("Code 128 B", () => {
  it("tabela: 106 padrões distintos, cada um com 11 módulos e 3 barras", () => {
    expect(PADROES).toHaveLength(106);
    expect(new Set(PADROES).size).toBe(106);
    for (const p of PADROES) expect([...p].reduce((t, d) => t + Number(d), 0)).toBe(11);
  });

  it("verificador calculado à mão: 'AB' → (104 + 33×1 + 34×2) mod 103 = 102", () => {
    expect(simbolosCode128B("AB")).toEqual([104, 33, 34, 102]);
  });

  it("SKU típico 'VES-01-P' e larguras: 11 módulos por símbolo + 13 da parada", () => {
    // V=54, E=37, S=51, -=13, 0=16, 1=17, -=13, P=48
    // 104 + 54 + 74 + 153 + 52 + 80 + 102 + 91 + 384 = 1094 → 1094 mod 103 = 64
    expect(simbolosCode128B("VES-01-P")).toEqual([104, 54, 37, 51, 13, 16, 17, 13, 48, 64]);
    const l = largurasCode128("VES-01-P")!;
    expect(l.reduce((t, x) => t + x, 0)).toBe(10 * 11 + 13);
  });

  it("acento ou texto vazio não gera código", () => {
    expect(largurasCode128("Vestído")).toBeNull();
    expect(largurasCode128("")).toBeNull();
  });
});
