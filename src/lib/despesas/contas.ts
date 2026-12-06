/** Contas a pagar: situação de cada conta e totais do mês. Puro. Datas "AAAA-MM-DD" no fuso de São Paulo. */

export interface ContaPagar {
  id: string;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  pago_em: string | null;
}

export type SituacaoConta = "paga" | "atrasada" | "vence_hoje" | "proxima" | "a_vencer";

export const ROTULO_SITUACAO: Record<SituacaoConta, string> = {
  paga: "Paga",
  atrasada: "Atrasada",
  vence_hoje: "Vence hoje",
  proxima: "Vence em breve",
  a_vencer: "A pagar",
};

/** "Em breve" = nos próximos 3 dias. */
export function situacaoConta(c: Pick<ContaPagar, "vencimento" | "pago_em">, hoje: string): SituacaoConta {
  if (c.pago_em) return "paga";
  if (c.vencimento < hoje) return "atrasada";
  if (c.vencimento === hoje) return "vence_hoje";
  const dias = (Date.UTC(+c.vencimento.slice(0, 4), +c.vencimento.slice(5, 7) - 1, +c.vencimento.slice(8, 10)) - Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10))) / 86400000;
  return dias <= 3 ? "proxima" : "a_vencer";
}

export interface ResumoContas {
  totalCentavos: number;
  pagoCentavos: number;
  aPagarCentavos: number;
  atrasadoCentavos: number;
  atrasadas: number;
  vencendo: number;
}

export function resumirContas(contas: readonly ContaPagar[], hoje: string): ResumoContas {
  const r: ResumoContas = { totalCentavos: 0, pagoCentavos: 0, aPagarCentavos: 0, atrasadoCentavos: 0, atrasadas: 0, vencendo: 0 };
  for (const c of contas) {
    const s = situacaoConta(c, hoje);
    r.totalCentavos += c.valor_centavos;
    if (s === "paga") r.pagoCentavos += c.valor_centavos;
    else r.aPagarCentavos += c.valor_centavos;
    if (s === "atrasada") {
      r.atrasadas += 1;
      r.atrasadoCentavos += c.valor_centavos;
    }
    if (s === "vence_hoje" || s === "proxima") r.vencendo += 1;
  }
  return r;
}

/** Ordem da lista: atrasadas, vencendo, a pagar (por vencimento) e por último as pagas. */
export function ordenarContas<T extends ContaPagar>(contas: readonly T[], hoje: string): T[] {
  const peso: Record<SituacaoConta, number> = { atrasada: 0, vence_hoje: 1, proxima: 2, a_vencer: 3, paga: 4 };
  return [...contas].sort((a, b) => peso[situacaoConta(a, hoje)] - peso[situacaoConta(b, hoje)] || a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao, "pt-BR"));
}

/**
 * Regime de caixa: quanto foi efetivamente pago em contas em cada mês, pelo dia do pagamento
 * (não pelo vencimento nem pela competência). Chave "AAAA-MM".
 */
export function pagoPorMes(contas: readonly { valor_centavos: number; pago_em: string | null }[]): Record<string, number> {
  const r: Record<string, number> = {};
  for (const c of contas) {
    if (!c.pago_em) continue;
    const mes = c.pago_em.slice(0, 7);
    r[mes] = (r[mes] ?? 0) + c.valor_centavos;
  }
  return r;
}
