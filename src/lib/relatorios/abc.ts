/**
 * Curva ABC (aba Curva ABC da planilha): ordena do maior para o menor valor e classifica pelo % acumulado.
 * A primeira linha é sempre A; depois, acumulado ≤ 80% → A, ≤ 95% → B, acima → C.
 * Só valores positivos formam a curva; itens com valor ≤ 0 (ex.: lucro negativo) ficam em C com participação 0.
 */
import { ZERO, dec } from "@/lib/financeiro/decimal";

export type ClasseABC = "A" | "B" | "C";

export interface LinhaABC<T> {
  item: T;
  valor: number;
  /** Fração do total positivo (0 a 1). */
  participacao: number;
  acumulado: number;
  classe: ClasseABC;
}

export const LIMITES_ABC = { a: 0.8, b: 0.95 } as const;

export function curvaABC<T>(itens: readonly T[], valor: (t: T) => number, nome: (t: T) => string = () => ""): LinhaABC<T>[] {
  const ordenados = [...itens].sort((x, y) => valor(y) - valor(x) || nome(x).localeCompare(nome(y), "pt-BR"));
  const total = ordenados.reduce((t, i) => (valor(i) > 0 ? t.plus(valor(i)) : t), ZERO);
  let acumulado = ZERO;
  return ordenados.map((item, k) => {
    const v = valor(item);
    if (v <= 0 || total.lte(0)) return { item, valor: v, participacao: 0, acumulado: acumulado.toNumber(), classe: "C" as const };
    const participacao = dec(v).div(total);
    acumulado = acumulado.plus(participacao);
    const classe: ClasseABC = k === 0 || acumulado.lte(LIMITES_ABC.a) ? "A" : acumulado.lte(LIMITES_ABC.b) ? "B" : "C";
    return { item, valor: v, participacao: participacao.toNumber(), acumulado: acumulado.toNumber(), classe };
  });
}

/** Quantos itens e quanto do valor em cada classe. */
export function resumoABC<T>(linhas: readonly LinhaABC<T>[]): Record<ClasseABC, { itens: number; valor: number; participacao: number }> {
  const r = { A: { itens: 0, valor: 0, participacao: 0 }, B: { itens: 0, valor: 0, participacao: 0 }, C: { itens: 0, valor: 0, participacao: 0 } };
  for (const l of linhas) {
    r[l.classe].itens += 1;
    r[l.classe].valor += l.valor;
    r[l.classe].participacao += l.participacao;
  }
  return r;
}
