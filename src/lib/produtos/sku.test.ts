import { describe, expect, it } from "vitest";
import { codigoPeca, codigoVariante, gradeVariantes, sufixoAleatorio } from "./sku";

describe("códigos automáticos", () => {
  it("peça: iniciais do nome sem acento + sufixo", () => {
    expect(codigoPeca("Vestido Midi Linho Helena", "7k2")).toBe("VML-7K2");
    expect(codigoPeca("Blusa de Seda", "AB")).toBe("BDS-AB");
    expect(codigoPeca("Saia", "X9")).toBe("SAI-X9");
    expect(codigoPeca("Calça Plus Size", "")).toBe("CPS-1");
    expect(codigoPeca("", "Q")).toBe("DG-Q");
  });
  it("variante: base + cor (3 letras) + tamanho", () => {
    expect(codigoVariante("VML-7K2", "Preto", "M")).toBe("VML-7K2-PRE-M");
    expect(codigoVariante("VML-7K2", "Açaí", "G1")).toBe("VML-7K2-ACA-G1");
    expect(codigoVariante("VML-7K2", null, "Plus Size")).toBe("VML-7K2-PLUSSIZE");
    expect(codigoVariante("VML-7K2", null, null)).toBe("VML-7K2");
  });
  it("grade cor × tamanho, com códigos únicos", () => {
    expect(gradeVariantes("B", ["Preto", "Prata"], ["P"]).map((v) => v.sku)).toEqual(["B-PRE-P", "B-PRA-P"]);
    expect(gradeVariantes("B", ["Preto", "Pretinho"], ["P"]).map((v) => v.sku)).toEqual(["B-PRE-P", "B-PRE-P2"]);
    expect(gradeVariantes("B", [], ["P", "M"])).toEqual([
      { sku: "B-P", cor: null, tamanho: "P" },
      { sku: "B-M", cor: null, tamanho: "M" },
    ]);
    expect(gradeVariantes("B", [], [])).toEqual([{ sku: "B", cor: null, tamanho: null }]);
  });
  it("sufixo sem caracteres confusos", () => {
    expect(sufixoAleatorio(() => 0)).toBe("222");
    expect(sufixoAleatorio(() => 0.999)).toBe("ZZZ");
  });
});
