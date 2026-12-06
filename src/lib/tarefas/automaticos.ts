/**
 * Eventos que entram sozinhos na agenda, a partir do que já está cadastrado
 * (sem digitar duas vezes): vencimento de contas, aniversário de clientes e meta do mês.
 * Puro. Datas "AAAA-MM-DD" no calendário de São Paulo.
 */
import { situacaoConta } from "@/lib/despesas/contas";
import { nomeDoMes } from "@/lib/relatorios/periodo";
import { expandirOcorrencias, type Recorrencia } from "./recorrencia";

export type TipoAutomatico = "conta" | "aniversario" | "meta";

export interface EventoAutomatico {
  id: string;
  tipo: TipoAutomatico;
  dia: string;
  titulo: string;
  detalhe: string | null;
  href: string;
  /** erro = conta atrasada; alerta = vence hoje ou em breve. */
  tom: "erro" | "alerta" | "neutro";
}

export interface EntradaAutomaticos {
  de: string;
  ate: string;
  hoje: string;
  contas: readonly { id: string; descricao: string; valor_centavos: number; vencimento: string; pago_em: string | null }[];
  clientes: readonly { id: string; nome: string; data_nascimento: string | null; ativo: boolean }[];
  metas: readonly { mes: string; faturamentoCentavos: number }[];
  /** Formata centavos (injetado para manter o módulo sem Intl de moeda). */
  moeda: (centavos: number) => string;
}

const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;

const ROTULO_CONTA = { atrasada: "Atrasada", vence_hoje: "Vence hoje", proxima: "Vence em breve", a_vencer: null, paga: "Paga" } as const;

export function eventosAutomaticos(e: EntradaAutomaticos): EventoAutomatico[] {
  const lista: EventoAutomatico[] = [];

  for (const c of e.contas) {
    if (c.vencimento < e.de || c.vencimento > e.ate) continue;
    const s = situacaoConta(c, e.hoje);
    lista.push({
      id: `conta:${c.id}`,
      tipo: "conta",
      dia: c.vencimento,
      titulo: `Pagar ${c.descricao}`,
      detalhe: [e.moeda(c.valor_centavos), ROTULO_CONTA[s]].filter(Boolean).join(" · "),
      href: `/despesas?mes=${c.vencimento.slice(0, 7)}`,
      tom: s === "atrasada" ? "erro" : s === "vence_hoje" || s === "proxima" ? "alerta" : "neutro",
    });
  }

  const anoDe = +e.de.slice(0, 4);
  const anoAte = +e.ate.slice(0, 4);
  for (const c of e.clientes) {
    if (!c.ativo || !c.data_nascimento) continue;
    const mmdd = c.data_nascimento.slice(5, 10);
    for (let ano = anoDe; ano <= anoAte; ano++) {
      const dia = `${ano}-${mmdd === "02-29" && !bissexto(ano) ? "02-28" : mmdd}`;
      if (dia < e.de || dia > e.ate) continue;
      lista.push({ id: `aniv:${c.id}:${ano}`, tipo: "aniversario", dia, titulo: `Aniversário de ${c.nome.split(" ")[0]}`, detalhe: c.nome, href: `/clientes/${c.id}`, tom: "neutro" });
    }
  }

  for (const m of e.metas) {
    const dia = `${m.mes}-01`;
    if (dia < e.de || dia > e.ate || m.faturamentoCentavos <= 0) continue;
    lista.push({ id: `meta:${m.mes}`, tipo: "meta", dia, titulo: `Meta de ${nomeDoMes(m.mes)}: ${e.moeda(m.faturamentoCentavos)}`, detalhe: null, href: `/dashboard?mes=${m.mes}`, tom: "neutro" });
  }

  const peso: Record<TipoAutomatico, number> = { conta: 0, meta: 1, aniversario: 2 };
  return lista.sort((a, b) => a.dia.localeCompare(b.dia) || peso[a.tipo] - peso[b.tipo] || a.titulo.localeCompare(b.titulo, "pt-BR"));
}

/** Contas não pagas com vencimento até `ate` (inclui as atrasadas de qualquer data). */
export function contasPendentesAte<T extends { vencimento: string; pago_em: string | null }>(contas: readonly T[], ate: string): T[] {
  return contas.filter((c) => !c.pago_em && c.vencimento <= ate).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

export interface ItemAgenda {
  id: string;
  tipo: TipoAutomatico | "tarefa";
  dia: string;
  titulo: string;
  detalhe: string | null;
  href: string;
  tom: "erro" | "alerta" | "neutro";
}

/**
 * Agenda dos próximos `dias` dias (contando hoje) para o Início: tarefas abertas
 * (com as repetições), contas, aniversários e metas. Contas atrasadas entram no topo.
 */
export function agendaProxima(e: Omit<EntradaAutomaticos, "de" | "ate"> & {
  dias: number;
  tarefas: readonly { id: string; titulo: string; status: string; inicio: string; recorrencia?: string | null; prioridade?: string | null }[];
}): ItemAgenda[] {
  const ate = somarDias(e.hoje, e.dias - 1);
  const abertas = e.tarefas.filter((t) => t.status !== "feito").map((t) => ({ ...t, recorrencia: (t.recorrencia ?? null) as Recorrencia }));
  const tarefas: ItemAgenda[] = expandirOcorrencias(abertas, e.hoje, ate).map((o) => ({
    id: `tarefa:${o.tarefa.id}:${o.dia}`,
    tipo: "tarefa",
    dia: o.dia,
    titulo: o.tarefa.titulo,
    detalhe: o.tarefa.prioridade === "alta" ? "Prioridade alta" : null,
    href: "/tarefas",
    tom: o.tarefa.prioridade === "alta" ? "alerta" : "neutro",
  }));
  const atrasadas = eventosAutomaticos({ ...e, contas: e.contas.filter((c) => c.vencimento < e.hoje), de: "0000-01-01", ate: somarDias(e.hoje, -1), clientes: [], metas: [] });
  const proximos = eventosAutomaticos({ ...e, de: e.hoje, ate, metas: e.metas.filter((m) => `${m.mes}-01` === e.hoje) });
  const peso = { conta: 0, tarefa: 1, meta: 2, aniversario: 3 } as const;
  return [...atrasadas, ...[...proximos, ...tarefas].sort((a, b) => a.dia.localeCompare(b.dia) || peso[a.tipo] - peso[b.tipo])];
}

function somarDias(dia: string, n: number): string {
  return new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);
}
