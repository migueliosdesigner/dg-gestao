/**
 * Formatação para a interface (pt-BR). Dinheiro chega sempre em centavos inteiros.
 * Valores ausentes viram "—" (nunca "R$ NaN" ou 0 inventado).
 */

export const VAZIO = "—";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 123456 → "R$ 1.234,56" */
export function formatarMoeda(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined || !Number.isFinite(centavos)) return VAZIO;
  return moeda.format(centavos / 100);
}

/** 0.183858 → "18,39%" (decimal → percentual, 2 casas por padrão) */
export function formatarPercentual(decimal: number | null | undefined, casas = 2): string {
  if (decimal === null || decimal === undefined || !Number.isFinite(decimal)) return VAZIO;
  return new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(decimal);
}

/** 1.750877 → "1,75×" */
export function formatarMultiplicador(valor: number | null | undefined, casas = 2): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return VAZIO;
  return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(valor)}×`;
}

/** Inteiros e quantidades: 1234 → "1.234" */
export function formatarNumero(valor: number | null | undefined, casas = 0): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return VAZIO;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(valor);
}

function paraData(valor: Date | string): Date | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  // "aaaa-mm-dd" puro é data de calendário: interpretar no fuso local, não em UTC.
  const soData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  const d = soData ? new Date(Number(soData[1]), Number(soData[2]) - 1, Number(soData[3])) : new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** → "05/12/2026" (fuso de São Paulo) */
export function formatarData(valor: Date | string | null | undefined, fuso = "America/Sao_Paulo"): string {
  if (valor === null || valor === undefined) return VAZIO;
  const d = paraData(valor);
  if (!d) return VAZIO;
  const soData = typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(soData ? {} : { timeZone: fuso }),
  }).format(d);
}

/** → "05/12/2026 14:30" (fuso de São Paulo) */
export function formatarDataHora(valor: Date | string | null | undefined, fuso = "America/Sao_Paulo"): string {
  if (valor === null || valor === undefined) return VAZIO;
  const d = paraData(valor);
  if (!d) return VAZIO;
  const partes = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: fuso,
  }).formatToParts(d);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}/${p("month")}/${p("year")} ${p("hour")}:${p("minute")}`;
}

/**
 * Converte o que a usuária digita em reais para centavos inteiros.
 * Aceita "1.234,56", "1234,56", "R$ 49,90", "49.90" e "49". Inválido → null.
 */
export function reaisParaCentavos(texto: string): number | null {
  let s = texto.replace(/R\$/gi, "").replace(/\s/g, "").trim();
  if (s === "") return null;
  const negativo = s.startsWith("-");
  if (negativo) s = s.slice(1);
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [inteiro, frac = ""] = s.split(".");
  const centavos = Number(inteiro) * 100 + Number(frac.padEnd(2, "0"));
  return negativo ? -centavos : centavos;
}

/** "8" ou "8,5" (em %) → 0.08 / 0.085. Inválido → null. */
export function percentualParaDecimal(texto: string): number | null {
  const s = texto.replace("%", "").replace(/\s/g, "").replace(",", ".");
  if (s === "" || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  // Evita erro de ponto flutuante (8.5 / 100 = 0.085 exato até 6 casas)
  return Math.round((Number(s) / 100) * 1e6) / 1e6;
}
