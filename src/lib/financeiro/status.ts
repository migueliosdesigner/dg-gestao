import type { Decimal } from "./decimal";

export type StatusRentabilidade = "dados_insuficientes" | "prejuizo" | "abaixo_margem" | "dentro_margem" | "acima_margem";

export const TOLERANCIA_PADRAO = 0.05;

export const ROTULO_STATUS: Record<StatusRentabilidade, string> = {
  dados_insuficientes: "Faltam dados",
  prejuizo: "Venda com prejuízo",
  abaixo_margem: "Margem abaixo da meta",
  dentro_margem: "Preço saudável",
  acima_margem: "Acima da meta",
};

export interface StatusEntrada {
  /** true se falta P ou CD, P <= 0 ou algum denominador <= 0. */
  insuficiente: boolean;
  lucroEstimado: Decimal | null;
  margemLucro: Decimal | null;
  margemDesejada: Decimal;
  tolerancia: Decimal;
}

/**
 * Prejuízo: lucro < 0 · Abaixo: 0 <= margem < M · Dentro: M <= margem <= M + T · Acima: margem > M + T.
 */
export function statusRentabilidade(e: StatusEntrada): StatusRentabilidade {
  if (e.insuficiente || e.lucroEstimado === null || e.margemLucro === null) return "dados_insuficientes";
  if (e.lucroEstimado.lt(0)) return "prejuizo";
  if (e.margemLucro.lt(e.margemDesejada)) return "abaixo_margem";
  if (e.margemLucro.lte(e.margemDesejada.plus(e.tolerancia))) return "dentro_margem";
  return "acima_margem";
}
