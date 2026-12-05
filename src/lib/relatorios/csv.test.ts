import { describe, expect, it } from "vitest";
import { celulaCsv, gerarCsv, pctCsv, reaisCsv } from "./csv";
import { intervaloDoPeriodo } from "./periodos";

describe("CSV para Excel em português", () => {
  it("usa ponto e vírgula, vírgula decimal, BOM e aspas quando precisa", () => {
    expect(gerarCsv([["Produto", "Valor"], ['Blusa "Seda"; P', 1234.5], [null, -3]])).toBe('﻿Produto;Valor\r\n"Blusa ""Seda""; P";1234,5\r\n;-3\r\n');
    expect(celulaCsv("linha\nquebrada")).toBe('"linha\nquebrada"');
    expect(celulaCsv(" espaço")).toBe('" espaço"');
    expect(celulaCsv(Number.NaN)).toBe("");
    expect(celulaCsv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(celulaCsv("-0,05")).toBe("-0,05");
  });

  it("converte centavos e percentuais", () => {
    expect(reaisCsv(123456)).toBe("1234,56");
    expect(reaisCsv(-5)).toBe("-0,05");
    expect(reaisCsv(null)).toBeNull();
    expect(pctCsv(0.12345)).toBe("12,35");
    expect(pctCsv(null)).toBeNull();
  });
});

describe("períodos dos relatórios", () => {
  it("calcula de/ate no calendário", () => {
    expect(intervaloDoPeriodo("mes", "2026-12-05")).toEqual({ de: "2026-12-01", ate: "2026-12-05" });
    expect(intervaloDoPeriodo("mes_anterior", "2026-03-10")).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(intervaloDoPeriodo("3m", "2026-01-15")).toEqual({ de: "2025-11-01", ate: "2026-01-15" });
    expect(intervaloDoPeriodo("12m", "2026-12-05")).toEqual({ de: "2026-01-01", ate: "2026-12-05" });
    expect(intervaloDoPeriodo("ano", "2026-12-05")).toEqual({ de: "2026-01-01", ate: "2026-12-05" });
    expect(intervaloDoPeriodo("tudo", "2026-12-05")).toEqual({ de: null, ate: "2026-12-05" });
  });
});
