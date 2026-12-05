/** Alertas do dashboard que dependem de datas (no calendário de São Paulo). */
import { diferencaDias, partesSP } from "@/lib/tarefas/datas";

const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;

/** Próximo aniversário a partir de `hoje` (29/02 vira 28/02 em ano não bissexto). */
export function proximoAniversario(nascimento: string, hoje: string): string {
  const mmdd = nascimento.slice(5, 10);
  const no = (ano: number) => `${ano}-${mmdd === "02-29" && !bissexto(ano) ? "02-28" : mmdd}`;
  const ano = +hoje.slice(0, 4);
  return no(ano) >= hoje ? no(ano) : no(ano + 1);
}

export interface Aniversariante {
  id: string;
  nome: string;
  dia: string;
  emDias: number;
}

/** Clientes ativas que fazem aniversário de hoje até `dias` − 1 dias à frente (padrão: 7 dias). */
export function aniversariantes(clientes: readonly { id: string; nome: string; data_nascimento: string | null; ativo: boolean }[], hoje: string, dias = 7): Aniversariante[] {
  const lista: Aniversariante[] = [];
  for (const c of clientes) {
    if (!c.ativo || !c.data_nascimento) continue;
    const dia = proximoAniversario(c.data_nascimento, hoje);
    const emDias = diferencaDias(hoje, dia);
    if (emDias < dias) lista.push({ id: c.id, nome: c.nome, dia, emDias });
  }
  return lista.sort((a, b) => a.emDias - b.emDias || a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Tarefas não concluídas cujo prazo (fim, ou início) já passou. */
export function tarefasAtrasadas<T extends { status: string; inicio: string; fim: string | null }>(tarefas: readonly T[], hoje: string): T[] {
  return tarefas.filter((t) => t.status !== "feito" && partesSP(t.fim ?? t.inicio).dia < hoje);
}
