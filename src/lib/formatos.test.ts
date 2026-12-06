import { describe, expect, it } from "vitest";
import {
  VAZIO,
  formatarData,
  formatarDataHora,
  formatarMoeda,
  formatarMultiplicador,
  formatarNumero,
  formatarPercentual,
  percentualParaDecimal,
  reaisParaCentavos,
} from "./formatos";

// Intl usa espaço não separável entre "R$" e o número.
const semNbsp = (s: string) => s.replace(/ /g, " ");

describe("formatarMoeda", () => {
  it("centavos → R$ 1.234,56", () => expect(semNbsp(formatarMoeda(123456))).toBe("R$ 1.234,56"));
  it("zero", () => expect(semNbsp(formatarMoeda(0))).toBe("R$ 0,00"));
  it("negativo", () => expect(semNbsp(formatarMoeda(-917))).toBe("-R$ 9,17"));
  it("milhões", () => expect(semNbsp(formatarMoeda(123456789))).toBe("R$ 1.234.567,89"));
  it("ausente vira —", () => {
    expect(formatarMoeda(null)).toBe(VAZIO);
    expect(formatarMoeda(undefined)).toBe(VAZIO);
    expect(formatarMoeda(Number.NaN)).toBe(VAZIO);
  });
});

describe("formatarPercentual", () => {
  it("decimal → 18,39%", () => expect(semNbsp(formatarPercentual(0.183858))).toBe("18,39%"));
  it("casas configuráveis", () => expect(semNbsp(formatarPercentual(0.095, 1))).toBe("9,5%"));
  it("negativo", () => expect(semNbsp(formatarPercentual(-0.029085))).toBe("-2,91%"));
  it("ausente vira —", () => expect(formatarPercentual(null)).toBe(VAZIO));
});

describe("formatarMultiplicador e formatarNumero", () => {
  it("1,75×", () => expect(formatarMultiplicador(1.750877)).toBe("1,75×"));
  it("1.234", () => expect(formatarNumero(1234)).toBe("1.234"));
  it("ausentes", () => {
    expect(formatarMultiplicador(null)).toBe(VAZIO);
    expect(formatarNumero(Number.POSITIVE_INFINITY)).toBe(VAZIO);
  });
});

describe("datas pt-BR", () => {
  it("data de calendário não muda de dia por fuso", () => expect(formatarData("2026-12-05")).toBe("05/12/2026"));
  it("instante UTC é mostrado no horário de São Paulo", () => {
    // 02:30 UTC de 05/12 = 23:30 de 04/12 em São Paulo (UTC−3)
    expect(formatarData("2026-12-05T02:30:00Z")).toBe("04/12/2026");
    expect(formatarDataHora("2026-12-05T02:30:00Z")).toBe("04/12/2026 23:30");
  });
  it("Date", () => expect(formatarData(new Date("2026-01-09T12:00:00-03:00"))).toBe("09/01/2026"));
  it("inválida ou ausente vira —", () => {
    expect(formatarData("não é data")).toBe(VAZIO);
    expect(formatarData(null)).toBe(VAZIO);
    expect(formatarDataHora(undefined)).toBe(VAZIO);
  });
});

describe("reaisParaCentavos", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["R$ 49,90", 4990],
    ["49,9", 4990],
    ["49.90", 4990],
    ["49", 4900],
    ["1.234", 123400],
    ["0,01", 1],
    ["-5,00", -500],
  ])("%s → %d", (texto, esperado) => expect(reaisParaCentavos(texto)).toBe(esperado));

  it.each(["", "abc", "1,234,5", "49,999", "R$"])("inválido: %j", (texto) => expect(reaisParaCentavos(texto)).toBeNull());
});

describe("percentualParaDecimal", () => {
  it.each([
    ["8", 0.08],
    ["8,5", 0.085],
    ["3.5%", 0.035],
    ["0", 0],
  ])("%s → %d", (texto, esperado) => expect(percentualParaDecimal(texto)).toBe(esperado));
  it("inválido", () => expect(percentualParaDecimal("oito")).toBeNull());
});
