/**
 * Contas a pagar: situação de cada conta, totais, filtros e caixa. Puro.
 * Datas "AAAA-MM-DD" no calendário de São Paulo (hoje vem de diaEmSaoPaulo).
 *
 * A situação é sempre derivada (nunca gravada): do valor, do que já foi pago (pagamentos − estornos,
 * mantido pelo banco em pago_centavos) e do vencimento comparado com hoje.
 * Competência (mês da conta, entra na DRE pelas despesas) ≠ saída de caixa (data efetiva de cada pagamento).
 */

export interface ContaPagar {
  id: string;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  pago_em: string | null;
  /** Pagamentos − estornos. Sem a migration 0012: valor se pago_em, senão 0 (ver normalizarConta). */
  pago_centavos: number;
}

export type SituacaoConta = "paga" | "parcial" | "atrasada" | "vence_hoje" | "a_vencer";
/** Prazo pelo vencimento (para contas com saldo): vencida, hoje, em até 3 dias ou depois. */
export type PrazoConta = "vencida" | "hoje" | "proxima" | "futura";

export const ROTULO_SITUACAO: Record<SituacaoConta, string> = {
  paga: "Pago",
  parcial: "Parcialmente pago",
  atrasada: "Vencido",
  vence_hoje: "Vence hoje",
  a_vencer: "A vencer",
};

export const SITUACOES: readonly SituacaoConta[] = ["atrasada", "vence_hoje", "a_vencer", "parcial", "paga"];

export const FORMAS_PAGAMENTO_CONTA = [
  { valor: "pix", rotulo: "PIX" },
  { valor: "boleto", rotulo: "Boleto" },
  { valor: "dinheiro", rotulo: "Dinheiro" },
  { valor: "debito", rotulo: "Cartão de débito" },
  { valor: "credito", rotulo: "Cartão de crédito" },
  { valor: "transferencia", rotulo: "Transferência" },
  { valor: "outro", rotulo: "Outro" },
] as const;
export type FormaPagamentoConta = (typeof FORMAS_PAGAMENTO_CONTA)[number]["valor"];
export const rotuloForma = (f: string | null) => FORMAS_PAGAMENTO_CONTA.find((x) => x.valor === f)?.rotulo ?? null;

const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const diasEntre = (de: string, ate: string) => Math.round((utc(ate) - utc(de)) / 86400000);

/** Linha do banco → conta, aceitando banco sem a migration 0012 (sem pago_centavos). */
export function normalizarConta<T extends { valor_centavos: number | string; pago_em: string | null; pago_centavos?: number | string | null }>(c: T): T & { valor_centavos: number; pago_centavos: number } {
  const valor = Number(c.valor_centavos);
  const pago = c.pago_centavos === undefined || c.pago_centavos === null ? (c.pago_em ? valor : 0) : Number(c.pago_centavos);
  return { ...c, valor_centavos: valor, pago_centavos: pago };
}

export const restanteConta = (c: Pick<ContaPagar, "valor_centavos" | "pago_centavos">) => Math.max(0, c.valor_centavos - c.pago_centavos);

export function prazoConta(vencimento: string, hoje: string): PrazoConta {
  if (vencimento < hoje) return "vencida";
  if (vencimento === hoje) return "hoje";
  return diasEntre(hoje, vencimento) <= 3 ? "proxima" : "futura";
}

export function situacaoConta(c: Pick<ContaPagar, "vencimento" | "valor_centavos" | "pago_centavos">, hoje: string): SituacaoConta {
  if (restanteConta(c) === 0) return "paga";
  if (c.pago_centavos > 0) return "parcial";
  const p = prazoConta(c.vencimento, hoje);
  return p === "vencida" ? "atrasada" : p === "hoje" ? "vence_hoje" : "a_vencer";
}

/** Tom visual: vermelho para saldo vencido, amarelo para saldo que vence hoje ou em até 3 dias. */
export function tomConta(c: Pick<ContaPagar, "vencimento" | "valor_centavos" | "pago_centavos">, hoje: string): "erro" | "alerta" | "ok" | "neutro" {
  if (restanteConta(c) === 0) return "ok";
  const p = prazoConta(c.vencimento, hoje);
  return p === "vencida" ? "erro" : p === "futura" ? "neutro" : "alerta";
}

export interface ResumoContas {
  totalCentavos: number;
  pagoCentavos: number;
  aPagarCentavos: number;
  atrasadoCentavos: number;
  atrasadas: number;
  /** Saldo que vence hoje ou nos próximos 3 dias. */
  vencendoCentavos: number;
  vencendo: number;
}

export function resumirContas(contas: readonly ContaPagar[], hoje: string): ResumoContas {
  const r: ResumoContas = { totalCentavos: 0, pagoCentavos: 0, aPagarCentavos: 0, atrasadoCentavos: 0, atrasadas: 0, vencendoCentavos: 0, vencendo: 0 };
  for (const c of contas) {
    const resta = restanteConta(c);
    r.totalCentavos += c.valor_centavos;
    r.pagoCentavos += c.valor_centavos - resta;
    r.aPagarCentavos += resta;
    if (resta === 0) continue;
    const p = prazoConta(c.vencimento, hoje);
    if (p === "vencida") {
      r.atrasadas += 1;
      r.atrasadoCentavos += resta;
    } else if (p !== "futura") {
      r.vencendo += 1;
      r.vencendoCentavos += resta;
    }
  }
  return r;
}

/** Ordem da lista: vencidas primeiro, depois os vencimentos mais próximos; quitadas no fim. */
export function ordenarContas<T extends ContaPagar>(contas: readonly T[], hoje: string): T[] {
  const peso = (c: T) => (restanteConta(c) === 0 ? 2 : c.vencimento < hoje ? 0 : 1);
  return [...contas].sort((a, b) => peso(a) - peso(b) || a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao, "pt-BR"));
}

export interface FiltroContas {
  situacao?: SituacaoConta | "";
  categoria?: string;
}

/** "Vencido" inclui as parcialmente pagas que já venceram (o saldo está atrasado). */
export function filtrarContas<T extends ContaPagar & { categoria_id: string | null }>(contas: readonly T[], f: FiltroContas, hoje: string): T[] {
  return contas.filter((c) => {
    if (f.categoria && (f.categoria === "sem" ? c.categoria_id !== null : c.categoria_id !== f.categoria)) return false;
    if (!f.situacao) return true;
    const s = situacaoConta(c, hoje);
    if (f.situacao === "atrasada") return restanteConta(c) > 0 && c.vencimento < hoje;
    return s === f.situacao;
  });
}

export interface PagamentoConta {
  id: string;
  conta_id: string;
  tipo: "pagamento" | "estorno";
  estorno_de: string | null;
  data: string;
  valor_centavos: number;
  forma: string | null;
  observacao: string | null;
  criado_em: string;
}

/** Pagamentos válidos (não estornados) — os que aparecem como saída de caixa na agenda. */
export function pagamentosValidos<T extends Pick<PagamentoConta, "id" | "tipo" | "estorno_de">>(pagamentos: readonly T[]): T[] {
  const estornados = new Set(pagamentos.filter((p) => p.tipo === "estorno").map((p) => p.estorno_de));
  return pagamentos.filter((p) => p.tipo === "pagamento" && !estornados.has(p.id));
}

/**
 * Regime de caixa: quanto saiu em contas em cada mês, pela data efetiva de cada pagamento
 * (não pelo vencimento nem pela competência). Estorno anula o pagamento. Chave "AAAA-MM".
 */
export function pagoPorMes(pagamentos: readonly Pick<PagamentoConta, "data" | "valor_centavos" | "tipo">[]): Record<string, number> {
  const r: Record<string, number> = {};
  for (const p of pagamentos) {
    const mes = p.data.slice(0, 7);
    r[mes] = (r[mes] ?? 0) + (p.tipo === "estorno" ? -p.valor_centavos : p.valor_centavos);
  }
  return r;
}
