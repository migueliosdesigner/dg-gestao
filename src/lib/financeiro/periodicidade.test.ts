import { describe, expect, it } from "vitest";
import { converterParaMensal } from "./periodicidade";

describe("converterParaMensal", () => {
  it("mensal fica igual", () => expect(converterParaMensal(10000, "mensal")!.toNumber()).toBe(10000));
  it("anual ÷ 12", () => expect(converterParaMensal(120000, "anual")!.toNumber()).toBe(10000));
  it("trimestral ÷ 3", () => expect(converterParaMensal(30000, "trimestral")!.toNumber()).toBe(10000));
  it("semanal × 52 ÷ 12", () => expect(converterParaMensal(1200, "semanal")!.toNumber()).toBe(5200));
  it("única fica fora do rateio", () => expect(converterParaMensal(10000, "unica")).toBeNull());
  it("mantém a fração exata (sem arredondar no meio)", () => {
    // 1.000,00 por ano = 83,333… por mês
    expect(converterParaMensal(100000, "anual")!.mul(12).toNumber()).toBe(100000);
  });
});
