import { Decimal, ZERO, dec } from "./decimal";

export type Periodicidade = "mensal" | "semanal" | "trimestral" | "anual" | "unica";

export interface DespesaParaRateio {
  valorCentavos: number;
  periodicidade: Periodicidade;
  /** Despesas inativas não entram. Padrão: true. */
  ativa?: boolean;
  /** Só despesas fixas entram no rateio. Padrão: "fixa". */
  tipo?: "fixa" | "variavel";
}

/**
 * Converte um valor de uma periodicidade para o equivalente mensal (em centavos, exato).
 * anual ÷ 12 · trimestral ÷ 3 · semanal × 52 ÷ 12 · única = fora do rateio (null).
 */
export function converterParaMensal(valorCentavos: number, periodicidade: Periodicidade): Decimal | null {
  const v = dec(valorCentavos);
  switch (periodicidade) {
    case "mensal":
      return v;
    case "anual":
      return v.div(12);
    case "trimestral":
      return v.div(3);
    case "semanal":
      return v.mul(52).div(12);
    case "unica":
      return null;
  }
}

/** Soma das despesas fixas ativas convertidas para mês (centavos, exato). */
export function despesasFixasMensais(despesas: readonly DespesaParaRateio[]): Decimal {
  return despesas.reduce<Decimal>((total, d) => {
    if (d.ativa === false) return total;
    if ((d.tipo ?? "fixa") !== "fixa") return total;
    const mensal = converterParaMensal(d.valorCentavos, d.periodicidade);
    return mensal === null ? total : total.plus(mensal);
  }, ZERO);
}
