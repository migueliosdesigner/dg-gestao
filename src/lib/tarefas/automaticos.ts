/**
 * Eventos que entram sozinhos na agenda, derivados dos registros originais (sem tabela de eventos e
 * sem digitar duas vezes): vencimentos de contas, pagamentos feitos (data efetiva), aniversários de
 * clientes e meta do mês. IDs estáveis ("venc:<conta>", "pag:<pagamento>", "aniv:<cliente>:<ano>",
 * "meta:<mês>"), então qualquer mudança no cadastro aparece na hora.
 * Puro. Datas "AAAA-MM-DD" no calendário de São Paulo.
 */
import { mensagemAniversario, primeiroNome } from "@/lib/clientes/mensagens";
import { pagamentosValidos, restanteConta, rotuloForma, ROTULO_SITUACAO, situacaoConta, tomConta, type PagamentoConta } from "@/lib/despesas/contas";
import { nomeDoMes } from "@/lib/relatorios/periodo";
import { linkWhatsApp } from "@/lib/whatsapp";
import { expandirOcorrencias, type Recorrencia } from "./recorrencia";

export type TipoAutomatico = "vencimento" | "pagamento" | "aniversario" | "meta";

export interface AcaoEvento {
  rotulo: string;
  href: string;
  externo?: boolean;
}

export interface EventoAutomatico {
  id: string;
  tipo: TipoAutomatico;
  dia: string;
  titulo: string;
  detalhe: string | null;
  href: string;
  /** erro = saldo vencido; alerta = vence hoje ou em até 3 dias; ok = pago. */
  tom: "erro" | "alerta" | "ok" | "neutro";
  acoes: AcaoEvento[];
}

export interface ContaDaAgenda {
  id: string;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  pago_em: string | null;
  pago_centavos: number;
}

export interface EntradaAutomaticos {
  de: string;
  ate: string;
  hoje: string;
  contas: readonly ContaDaAgenda[];
  /** Pagamentos e estornos das contas (migration 0012). Estornados não aparecem. */
  pagamentos?: readonly Pick<PagamentoConta, "id" | "conta_id" | "tipo" | "estorno_de" | "data" | "valor_centavos" | "forma">[];
  clientes: readonly { id: string; nome: string; data_nascimento: string | null; ativo: boolean; telefone?: string | null }[];
  metas: readonly { mes: string; faturamentoCentavos: number }[];
  /** Formata centavos (injetado para manter o módulo sem Intl de moeda). */
  moeda: (centavos: number) => string;
}

const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
const dm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const linkConta = (c: Pick<ContaDaAgenda, "id" | "vencimento">, acao: "conta" | "pagar" = "conta") => `/despesas?mes=${c.vencimento.slice(0, 7)}&${acao}=${c.id}`;

/** Dia do aniversário no ano: quem nasceu em 29/02 comemora em 28/02 nos anos não bissextos. */
export function aniversarioNoAno(dataNascimento: string, ano: number): string {
  const mmdd = dataNascimento.slice(5, 10);
  return `${ano}-${mmdd === "02-29" && !bissexto(ano) ? "02-28" : mmdd}`;
}

export function eventosAutomaticos(e: EntradaAutomaticos): EventoAutomatico[] {
  const lista: EventoAutomatico[] = [];
  const porId = new Map(e.contas.map((c) => [c.id, c]));

  for (const c of e.contas) {
    if (c.vencimento < e.de || c.vencimento > e.ate) continue;
    const s = situacaoConta(c, e.hoje);
    const resta = restanteConta(c);
    const vencida = resta > 0 && c.vencimento < e.hoje;
    const detalhe =
      s === "paga"
        ? `${e.moeda(c.valor_centavos)} · Pago${c.pago_em ? ` em ${dm(c.pago_em)}` : ""}`
        : s === "parcial"
          ? `Falta ${e.moeda(resta)} de ${e.moeda(c.valor_centavos)} · ${vencida ? "Vencido" : ROTULO_SITUACAO.parcial}`
          : `${e.moeda(resta)} · ${ROTULO_SITUACAO[s]}`;
    lista.push({
      id: `venc:${c.id}`,
      tipo: "vencimento",
      dia: c.vencimento,
      titulo: s === "paga" ? `Venceu ${c.descricao}` : `Pagar ${c.descricao}`,
      detalhe,
      href: linkConta(c),
      tom: tomConta(c, e.hoje),
      acoes: [{ rotulo: "Ver conta", href: linkConta(c) }, ...(resta > 0 ? [{ rotulo: "Registrar pagamento", href: linkConta(c, "pagar") }] : [])],
    });
  }

  for (const p of pagamentosValidos(e.pagamentos ?? [])) {
    const c = porId.get(p.conta_id);
    if (!c || p.data < e.de || p.data > e.ate) continue;
    lista.push({
      id: `pag:${p.id}`,
      tipo: "pagamento",
      dia: p.data,
      titulo: `Pago: ${c.descricao}`,
      // Data efetiva (o dia do evento) × vencimento original
      detalhe: [e.moeda(p.valor_centavos), rotuloForma(p.forma), `vencimento ${dm(c.vencimento)}`].filter(Boolean).join(" · "),
      href: linkConta(c),
      tom: "ok",
      acoes: [{ rotulo: "Ver conta", href: linkConta(c) }],
    });
  }

  const anoDe = +e.de.slice(0, 4);
  const anoAte = +e.ate.slice(0, 4);
  for (const c of e.clientes) {
    if (!c.ativo || !c.data_nascimento) continue;
    for (let ano = anoDe; ano <= anoAte; ano++) {
      const dia = aniversarioNoAno(c.data_nascimento, ano);
      if (dia < e.de || dia > e.ate) continue;
      const zap = dia >= e.hoje ? linkWhatsApp(c.telefone, mensagemAniversario(c.nome, dia === e.hoje)) : linkWhatsApp(c.telefone);
      lista.push({
        id: `aniv:${c.id}:${ano}`,
        tipo: "aniversario",
        dia,
        titulo: `Aniversário de ${primeiroNome(c.nome)}`,
        detalhe: c.nome,
        href: `/clientes/${c.id}`,
        tom: "neutro",
        acoes: [{ rotulo: "Ver perfil", href: `/clientes/${c.id}` }, ...(zap ? [{ rotulo: "WhatsApp", href: zap, externo: true }] : [])],
      });
    }
  }

  for (const m of e.metas) {
    const dia = `${m.mes}-01`;
    if (dia < e.de || dia > e.ate || m.faturamentoCentavos <= 0) continue;
    const href = `/dashboard?mes=${m.mes}`;
    lista.push({ id: `meta:${m.mes}`, tipo: "meta", dia, titulo: `Meta de ${nomeDoMes(m.mes)}: ${e.moeda(m.faturamentoCentavos)}`, detalhe: null, href, tom: "neutro", acoes: [{ rotulo: "Ver no Início", href }] });
  }

  const peso: Record<TipoAutomatico, number> = { vencimento: 0, pagamento: 1, meta: 2, aniversario: 3 };
  return lista.sort((a, b) => a.dia.localeCompare(b.dia) || peso[a.tipo] - peso[b.tipo] || a.titulo.localeCompare(b.titulo, "pt-BR"));
}

/** Contas com saldo e vencimento até `ate` (inclui as vencidas de qualquer data). */
export function contasPendentesAte<T extends { vencimento: string; valor_centavos: number; pago_centavos: number }>(contas: readonly T[], ate: string): T[] {
  return contas.filter((c) => restanteConta(c) > 0 && c.vencimento <= ate).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

export interface ItemAgenda {
  id: string;
  tipo: TipoAutomatico | "tarefa";
  dia: string;
  titulo: string;
  detalhe: string | null;
  href: string;
  tom: "erro" | "alerta" | "ok" | "neutro";
}

/**
 * Agenda dos próximos `dias` dias (contando hoje) para o Início e para o quadro "Hoje" da Agenda:
 * tarefas abertas (com as repetições), contas com saldo, aniversários e metas. Vencidas entram no topo.
 */
export function agendaProxima(e: Omit<EntradaAutomaticos, "de" | "ate" | "pagamentos"> & {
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
  const comSaldo = e.contas.filter((c) => restanteConta(c) > 0);
  const vencidas = eventosAutomaticos({ ...e, contas: comSaldo.filter((c) => c.vencimento < e.hoje), de: "0000-01-01", ate: somarDias(e.hoje, -1), clientes: [], metas: [] });
  const proximos = eventosAutomaticos({ ...e, contas: comSaldo, de: e.hoje, ate, metas: e.metas.filter((m) => `${m.mes}-01` === e.hoje) });
  const peso = { vencimento: 0, pagamento: 1, tarefa: 2, meta: 3, aniversario: 4 } as const;
  return [...vencidas, ...[...proximos, ...tarefas].sort((a, b) => a.dia.localeCompare(b.dia) || peso[a.tipo] - peso[b.tipo])];
}

export function somarDias(dia: string, n: number): string {
  return new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);
}
