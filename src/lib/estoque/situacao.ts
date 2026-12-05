/** Situação do estoque, com a mesma regra da aba Estoque da planilha. */
export type SituacaoEstoque = "sem_estoque" | "repor" | "ok";

export const ROTULO_SITUACAO: Record<SituacaoEstoque, string> = {
  sem_estoque: "Sem estoque",
  repor: "Repor",
  ok: "Normal",
};

/** Planilha: saldo ≤ 0 → SEM ESTOQUE; saldo ≤ mínimo → REPOR; senão OK. */
export function situacaoEstoque(saldo: number, minimo: number): SituacaoEstoque {
  if (saldo <= 0) return "sem_estoque";
  if (saldo <= minimo) return "repor";
  return "ok";
}

/** A pior situação entre as variantes de um produto. */
export function piorSituacao(lista: readonly SituacaoEstoque[]): SituacaoEstoque {
  if (lista.includes("sem_estoque")) return "sem_estoque";
  if (lista.includes("repor")) return "repor";
  return "ok";
}
