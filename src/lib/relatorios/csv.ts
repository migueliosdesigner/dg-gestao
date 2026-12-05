/**
 * CSV para abrir direto no Excel em português: separador ";", vírgula decimal e BOM UTF-8 (acentos certos).
 * Dinheiro sai em reais sem "R$" (1234,56) e percentuais como número (12,34), para dar para somar na planilha.
 */
export type CelulaCsv = string | number | null | undefined;

const precisaAspas = /[";\r\n]/;
const pareceFormula = /^[=+\-@\t\r]/;
const pareceNumero = /^-?\d+(,\d+)?$/;

export function celulaCsv(v: CelulaCsv): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v).replace(".", ",") : "") : v;
  // Texto começando com = + - @ vira fórmula no Excel: um apóstrofo no início deixa como texto (números passam direto).
  if (typeof v === "string" && pareceFormula.test(s) && !pareceNumero.test(s)) s = `'${s}`;
  return precisaAspas.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function gerarCsv(linhas: readonly (readonly CelulaCsv[])[]): string {
  return "﻿" + linhas.map((l) => l.map(celulaCsv).join(";")).join("\r\n") + "\r\n";
}

/** Centavos → reais com duas casas (número, para o Excel somar). */
export const reaisCsv = (centavos: number | null | undefined) => (centavos === null || centavos === undefined ? null : (centavos / 100).toFixed(2).replace(".", ","));

/** Decimal → percentual com duas casas (0,1234 → "12,34"). */
export const pctCsv = (decimal: number | null | undefined) => (decimal === null || decimal === undefined || !Number.isFinite(decimal) ? null : (decimal * 100).toFixed(2).replace(".", ","));
