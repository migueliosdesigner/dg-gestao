/**
 * Pagamento da venda em uma ou várias formas, e vale-troca. Puro: sem React, sem Supabase.
 *
 * Ordem: o vale-troca paga primeiro (até o saldo dele), depois os valores digitados nas outras formas,
 * e a forma principal fica com o restante. A soma enviada é sempre igual ao total da venda.
 * Taxa do pedido = Σ(valor × taxa da forma) ÷ total (o vale não tem taxa); taxas fixas somam.
 * O banco refaz a mesma conta em registrar_venda_completa (migration 0010).
 */
import { dec } from "@/lib/financeiro/decimal";

export interface FormaPagamento {
  id: string;
  nome: string;
  taxa: number;
  taxaFixaCentavos: number;
}

export interface PagamentoExtra {
  formaId: string;
  valorCentavos: number;
  parcelas: number;
}

export type PagamentoEnvio =
  | { forma_pagamento_id: string; valor_centavos: number; parcelas: number }
  | { devolucao_id: string; valor_centavos: number; parcelas: 1 };

export interface PlanoPagamento {
  pagamentos: PagamentoEnvio[];
  /** O que a forma principal recebe (pode ser zero se vale e extras cobrem tudo). */
  restanteCentavos: number;
  valeCentavos: number;
  /** Taxa ponderada (decimal) e soma das taxas fixas, para a estimativa de lucro. */
  taxa: number;
  taxaFixaCentavos: number;
  erro: string | null;
}

export function planejarPagamento(entrada: {
  totalCentavos: number;
  formas: readonly FormaPagamento[];
  principal: { formaId: string | null; parcelas: number };
  extras: readonly PagamentoExtra[];
  vale?: { id: string; saldoCentavos: number } | null;
}): PlanoPagamento {
  const { totalCentavos: total, formas, principal } = entrada;
  const forma = (id: string | null) => formas.find((f) => f.id === id) ?? null;
  const valeCentavos = entrada.vale ? Math.max(0, Math.min(entrada.vale.saldoCentavos, total)) : 0;
  const extras = entrada.extras.filter((e) => e.valorCentavos > 0);
  const somaExtras = extras.reduce((t, e) => t + e.valorCentavos, 0);
  const restanteCentavos = total - valeCentavos - somaExtras;

  let erro: string | null = null;
  if (extras.some((e) => !forma(e.formaId))) erro = "Escolha a forma de cada parte do pagamento.";
  else if (restanteCentavos < 0) erro = `As partes do pagamento passam do total em ${(-restanteCentavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`;
  else if (restanteCentavos > 0 && !forma(principal.formaId)) erro = "Escolha a forma de pagamento.";

  const pagamentos: PagamentoEnvio[] = [];
  if (entrada.vale && valeCentavos > 0) pagamentos.push({ devolucao_id: entrada.vale.id, valor_centavos: valeCentavos, parcelas: 1 });
  for (const e of extras) pagamentos.push({ forma_pagamento_id: e.formaId, valor_centavos: e.valorCentavos, parcelas: e.parcelas });
  if (restanteCentavos > 0 && principal.formaId) pagamentos.push({ forma_pagamento_id: principal.formaId, valor_centavos: restanteCentavos, parcelas: principal.parcelas });

  let ponderada = dec(0);
  let taxaFixaCentavos = 0;
  for (const p of pagamentos) {
    if (!("forma_pagamento_id" in p)) continue;
    const f = forma(p.forma_pagamento_id);
    if (!f) continue;
    ponderada = ponderada.plus(dec(p.valor_centavos).mul(f.taxa));
    taxaFixaCentavos += f.taxaFixaCentavos;
  }
  // Sem total (brinde), vale a taxa da forma principal, como numa venda comum.
  const taxa = total > 0 ? ponderada.div(total).toDecimalPlaces(6).toNumber() : (forma(principal.formaId)?.taxa ?? 0);
  return { pagamentos, restanteCentavos, valeCentavos, taxa, taxaFixaCentavos, erro };
}

/** Crédito parcela; as outras formas, não. */
export const aceitaParcelas = (nome: string | undefined) => !!nome && /cr[eé]dito/i.test(nome);
