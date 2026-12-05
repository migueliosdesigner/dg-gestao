import { partesSP } from "./datas";

/** Ocorrências de tarefas recorrentes dentro de uma janela de datas (dias no fuso local, "AAAA-MM-DD"). */
export type Recorrencia = "diaria" | "semanal" | "mensal" | null;

export interface TarefaBase {
  id: string;
  inicio: string; // ISO
  recorrencia: Recorrencia;
}

export interface Ocorrencia<T> {
  tarefa: T;
  dia: string; // AAAA-MM-DD
  /** true na primeira ocorrência (a data original da tarefa). */
  original: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const diaISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const paraData = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(a!, m! - 1, d!);
};

/** Mensal no dia 31 cai no último dia dos meses mais curtos. */
function somarMeses(base: Date, meses: number): Date {
  const alvo = new Date(base.getFullYear(), base.getMonth() + meses, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(base.getDate(), ultimo));
}

export function expandirOcorrencias<T extends TarefaBase>(tarefas: readonly T[], de: string, ate: string, limite = 400): Ocorrencia<T>[] {
  const fim = paraData(ate);
  const ini = paraData(de);
  const saida: Ocorrencia<T>[] = [];
  for (const t of tarefas) {
    // Dia da tarefa no fuso de São Paulo, independente do fuso do navegador
    const base = paraData(partesSP(t.inicio).dia);
    if (!t.recorrencia) {
      if (base >= ini && base <= fim) saida.push({ tarefa: t, dia: diaISO(base), original: true });
      continue;
    }
    for (let i = 0; i < limite; i++) {
      const d =
        t.recorrencia === "diaria"
          ? new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)
          : t.recorrencia === "semanal"
            ? new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7 * i)
            : somarMeses(base, i);
      if (d > fim) break;
      if (d >= ini) saida.push({ tarefa: t, dia: diaISO(d), original: i === 0 });
    }
  }
  return saida.sort((a, b) => a.dia.localeCompare(b.dia));
}

/** Dias da grade do mês (semanas de domingo a sábado, completando com dias vizinhos). */
export function gradeDoMes(ano: number, mes: number): string[] {
  const primeiro = new Date(ano, mes, 1);
  const inicio = new Date(ano, mes, 1 - primeiro.getDay());
  const ultimo = new Date(ano, mes + 1, 0);
  const fim = new Date(ano, mes + 1, 0 + (6 - ultimo.getDay()));
  const dias: string[] = [];
  for (let d = inicio; d <= fim; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) dias.push(diaISO(d));
  return dias;
}

export function diasDaSemana(dia: string): string[] {
  const d = paraData(dia);
  const domingo = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => diaISO(new Date(domingo.getFullYear(), domingo.getMonth(), domingo.getDate() + i)));
}
