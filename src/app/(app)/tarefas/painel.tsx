"use client";

import { Cake, CalendarDays, ChevronLeft, ChevronRight, CircleCheck, ExternalLink, Flag, List, ListChecks, Plus, Receipt, Repeat, Rows3, Tags, Target, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState, useTransition } from "react";
import { ListaCategorias } from "@/app/(app)/configuracoes/categorias";
import { useResultadoAcao } from "@/components/comum/usar-resultado";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { AreaTexto, Campo, CLASSE_ENTRADA, Selecao } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import type { ResultadoAcao } from "@/lib/acoes";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import { formatarMoeda } from "@/lib/formatos";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { restanteConta } from "@/lib/despesas/contas";
import { eventosAutomaticos, somarDias, type EntradaAutomaticos, type EventoAutomatico, type TipoAutomatico } from "@/lib/tarefas/automaticos";
import { partesSP } from "@/lib/tarefas/datas";
import { diaISO, diasDaSemana, expandirOcorrencias, gradeDoMes, paraData, type Ocorrencia, type Recorrencia } from "@/lib/tarefas/recorrencia";
import { PRIORIDADES, RECORRENCIAS, STATUS_TAREFA } from "@/lib/validacao/operacao";
import { alterarStatusTarefa, excluirTarefa, moverTarefa, salvarTarefa } from "./acoes";

export interface TarefaDoCalendario {
  id: string;
  titulo: string;
  descricao: string | null;
  categoria_id: string | null;
  inicio: string;
  fim: string | null;
  dia_inteiro: boolean;
  prioridade: "baixa" | "media" | "alta";
  status: "a_fazer" | "fazendo" | "feito";
  recorrencia: Recorrencia;
  origem: string | null;
  origem_id: string | null;
}

type Vista = "mes" | "semana" | "lista";
export type DadosAutomaticos = Pick<EntradaAutomaticos, "contas" | "pagamentos" | "clientes" | "metas">;
const ICONE_AUTO = { vencimento: Receipt, pagamento: CircleCheck, aniversario: Cake, meta: Target } as const;
type TipoFiltro = TipoAutomatico | "tarefa";
/** Filtros por tipo de evento, com o ícone e a cor de cada um. */
const TIPOS: readonly { tipo: TipoFiltro; rotulo: string; icone: typeof Receipt; cor: string }[] = [
  { tipo: "tarefa", rotulo: "Tarefas", icone: ListChecks, cor: "text-marrom" },
  { tipo: "vencimento", rotulo: "Vencimentos", icone: Receipt, cor: "text-status-abaixo" },
  { tipo: "pagamento", rotulo: "Pagamentos", icone: CircleCheck, cor: "text-status-dentro" },
  { tipo: "aniversario", rotulo: "Aniversários", icone: Cake, cor: "text-caramelo" },
  { tipo: "meta", rotulo: "Metas", icone: Target, cor: "text-texto-suave" },
];
const COR_TOM = { erro: "text-status-prejuizo", alerta: "text-status-abaixo", ok: "text-status-dentro", neutro: "text-texto-suave" } as const;
const corEvento = (e: EventoAutomatico) => (e.tipo === "aniversario" ? "text-caramelo" : COR_TOM[e.tom]);
const BORDA_TOM = { erro: "border-status-prejuizo", alerta: "border-status-abaixo", ok: "border-status-dentro", neutro: "border-linha" } as const;
/** Atalhos de planejamento: preenchem o começo do título. */
const MODELOS = ["Post", "Stories", "Reels", "Campanha", "Lançamento", "Compra de fornecedor"] as const;
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const COR_PADRAO = "#C9A27E";
const ROTULO_ORIGEM: Record<string, string> = { "alerta:estoque": "Alerta de estoque", "alerta:margem": "Alerta de margem" };

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const nomeMes = (d: Date) => maiuscula(d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }));
const diaCurto = (dia: string) => {
  const d = paraData(dia);
  return `${SEMANA[d.getDay()]}, ${d.getDate()} ${d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}`;
};

function hora(t: TarefaDoCalendario) {
  if (t.dia_inteiro) return null;
  const ini = partesSP(t.inicio).hora;
  return t.fim ? `${ini}–${partesSP(t.fim).hora}` : ini;
}

// ---------------------------------------------------------------
// Formulário
// ---------------------------------------------------------------
function FormTarefa({ tarefa, dia, categorias, aoTerminar }: { tarefa: TarefaDoCalendario | null; dia: string; categorias: LinhaCategoria[]; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao, FormData>(salvarTarefa, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const router = useRouter();
  const notificar = useNotificar();
  const [excluindo, iniciar] = useTransition();
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  const t = tarefa;
  const ini = t ? partesSP(t.inicio) : null;
  const [titulo, setTitulo] = useState(t?.titulo ?? "");
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {t && <input type="hidden" name="id" value={t.id} />}
      {t?.origem && <input type="hidden" name="origem" value={t.origem} />}
      {t?.origem_id && <input type="hidden" name="origem_id" value={t.origem_id} />}
      <div className="sm:col-span-2">
        <Campo rotulo="Título" name="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} obrigatorio erro={erro("titulo")} autoFocus placeholder="Ex.: Pagar fornecedor, live de lançamento…" />
        {!t && (
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Modelos de tarefa">
            {MODELOS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTitulo((atual) => `${m}: ${atual.replace(/^[^:]{1,25}:\s*/, "")}`)}
                className="min-h-9 rounded-full border border-linha px-3 text-xs font-semibold text-texto-suave hover:border-caramelo hover:text-texto"
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>
      <Campo rotulo="Data" name="dia" type="date" defaultValue={ini?.dia ?? dia} obrigatorio erro={erro("dia")} />
      <div className="grid grid-cols-2 gap-2">
        <Campo rotulo="Início" name="hora_inicio" type="time" defaultValue={t && !t.dia_inteiro ? ini?.hora : ""} erro={erro("hora_inicio")} ajuda="Vazio = dia todo" />
        <Campo rotulo="Fim" name="hora_fim" type="time" defaultValue={t?.fim ? partesSP(t.fim).hora : ""} erro={erro("hora_fim")} />
      </div>
      <Selecao rotulo="Categoria (cor)" name="categoria_id" defaultValue={t?.categoria_id ?? ""}>
        <option value="">Sem categoria</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </Selecao>
      <Selecao rotulo="Repetir" name="recorrencia" defaultValue={t?.recorrencia ?? ""}>
        {RECORRENCIAS.map((r) => (
          <option key={r.valor} value={r.valor}>
            {r.rotulo}
          </option>
        ))}
      </Selecao>
      <Selecao rotulo="Prioridade" name="prioridade" defaultValue={t?.prioridade ?? "media"}>
        {PRIORIDADES.map((p) => (
          <option key={p.valor} value={p.valor}>
            {p.rotulo}
          </option>
        ))}
      </Selecao>
      <Selecao rotulo="Situação" name="status" defaultValue={t?.status ?? "a_fazer"}>
        {STATUS_TAREFA.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.rotulo}
          </option>
        ))}
      </Selecao>
      <AreaTexto rotulo="Detalhes" name="descricao" defaultValue={t?.descricao ?? ""} classeEnvoltorio="sm:col-span-2" />
      {t?.origem && t.origem !== "manual" && <p className="text-xs text-texto-suave sm:col-span-2">Criada a partir de: {ROTULO_ORIGEM[t.origem] ?? t.origem}</p>}
      {!estado.ok && !estado.campos && <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>}
      <div className="flex flex-wrap justify-between gap-2 sm:col-span-2">
        {t ? (
          <Botao
            variante="perigo"
            carregando={excluindo}
            onClick={() => {
              if (!window.confirm(t.recorrencia ? "Excluir a tarefa e todas as repetições?" : "Excluir esta tarefa?")) return;
              iniciar(async () => {
                const r = await excluirTarefa(t.id);
                notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Excluída." } : { tipo: "erro", texto: r.erro });
                if (r.ok) aoTerminar();
                router.refresh();
              });
            }}
          >
            <Trash2 size={15} aria-hidden /> Excluir
          </Botao>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Botao variante="secundario" onClick={aoTerminar}>
            Cancelar
          </Botao>
          <Botao type="submit" carregando={salvando}>
            Salvar
          </Botao>
        </div>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------
// Painel
// ---------------------------------------------------------------
export function PainelTarefas({ tarefas, categorias, automaticos }: { tarefas: TarefaDoCalendario[]; categorias: LinhaCategoria[]; automaticos: DadosAutomaticos }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [hoje] = useState(() => diaEmSaoPaulo(new Date()));
  const [vista, setVista] = useState<Vista>("mes");
  const [foco, setFoco] = useState(hoje); // dia de referência da navegação
  const [selecionado, setSelecionado] = useState(hoje);
  const [soAbertas, setSoAbertas] = useState(false);
  const [tipos, setTipos] = useState<ReadonlySet<TipoFiltro>>(() => new Set(TIPOS.map((t) => t.tipo)));
  const [evento, setEvento] = useState<EventoAutomatico | null>(null);
  const alternarTipo = (t: TipoFiltro) =>
    setTipos((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });
  const [categoria, setCategoria] = useState("");
  const [dialogo, setDialogo] = useState<{ aberto: boolean; tarefa: TarefaDoCalendario | null; dia: string }>({ aberto: false, tarefa: null, dia: hoje });
  const [gerirCategorias, setGerirCategorias] = useState(false);
  const [arrastando, setArrastando] = useState<string | null>(null);

  const cor = useMemo(() => new Map(categorias.map((c) => [c.id, c.cor ?? COR_PADRAO])), [categorias]);
  const nomeCat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias]);
  const visiveis = tipos.has("tarefa") ? tarefas.filter((t) => (!soAbertas || t.status !== "feito") && (categoria === "" || t.categoria_id === categoria)) : [];

  const dFoco = paraData(foco);
  const dias = vista === "mes" ? gradeDoMes(dFoco.getFullYear(), dFoco.getMonth()) : vista === "semana" ? diasDaSemana(foco) : [];
  const janela = vista === "lista" ? { de: hoje, ate: diaISO(new Date(paraData(hoje).getTime() + 45 * 86400000)) } : { de: dias[0]!, ate: dias[dias.length - 1]! };
  const ocorrencias = expandirOcorrencias(visiveis, janela.de, janela.ate);
  const porDia = new Map<string, Ocorrencia<TarefaDoCalendario>[]>();
  for (const o of ocorrencias) porDia.set(o.dia, [...(porDia.get(o.dia) ?? []), o]);
  for (const l of porDia.values()) l.sort((a, b) => (a.tarefa.dia_inteiro ? "" : a.tarefa.inicio).localeCompare(b.tarefa.dia_inteiro ? "" : b.tarefa.inicio));
  const atrasadas = visiveis.filter((t) => !t.recorrencia && t.status !== "feito" && partesSP(t.inicio).dia < hoje);
  // Vencimentos, aniversários e metas entram sozinhos (somente leitura: cada um abre a própria tela).
  // Janela visível e sempre o dia de hoje (para o quadro "Hoje").
  const autos = eventosAutomaticos({ ...automaticos, de: janela.de < hoje ? janela.de : hoje, ate: janela.ate > hoje ? janela.ate : hoje, hoje, moeda: formatarMoeda }).filter((e) => tipos.has(e.tipo));
  // Quadro Hoje: contas vencidas (de qualquer mês) e vencimentos dos próximos 7 dias, com saldo.
  const comSaldo = automaticos.contas.filter((c) => restanteConta(c) > 0);
  const vencidas = tipos.has("vencimento") ? eventosAutomaticos({ ...automaticos, pagamentos: [], clientes: [], metas: [], contas: comSaldo, de: "0000-01-01", ate: somarDias(hoje, -1), hoje, moeda: formatarMoeda }) : [];
  const proximosVenc = tipos.has("vencimento") ? eventosAutomaticos({ ...automaticos, pagamentos: [], clientes: [], metas: [], contas: comSaldo, de: somarDias(hoje, 1), ate: somarDias(hoje, 7), hoje, moeda: formatarMoeda }) : [];
  const autoPorDia = new Map<string, EventoAutomatico[]>();
  for (const e of autos) autoPorDia.set(e.dia, [...(autoPorDia.get(e.dia) ?? []), e]);
  const doDia = (dia: string) => ({ tarefas: porDia.get(dia) ?? [], autos: autoPorDia.get(dia) ?? [] });
  const hojeTarefas = expandirOcorrencias(visiveis, hoje, hoje).filter((o) => o.tarefa.status !== "feito");
  const hojeAutos = autoPorDia.get(hoje) ?? [];

  const navegar = (passo: number) => {
    if (vista === "mes") setFoco(diaISO(new Date(dFoco.getFullYear(), dFoco.getMonth() + passo, 1)));
    else setFoco(diaISO(new Date(dFoco.getFullYear(), dFoco.getMonth(), dFoco.getDate() + 7 * passo)));
  };
  const titulo = vista === "mes" ? nomeMes(dFoco) : vista === "semana" ? `${diaCurto(dias[0]!)} – ${diaCurto(dias[6]!)}` : "Próximos 45 dias";

  const executar = (fn: () => Promise<ResultadoAcao>) =>
    iniciar(async () => {
      const r = await fn();
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      router.refresh();
    });
  const abrirNova = (dia: string) => setDialogo({ aberto: true, tarefa: null, dia });
  const abrir = (t: TarefaDoCalendario) => setDialogo({ aberto: true, tarefa: t, dia: partesSP(t.inicio).dia });
  const fechar = () => {
    setDialogo((d) => ({ ...d, aberto: false }));
    router.refresh();
  };
  const soltar = (dia: string) => {
    const id = arrastando;
    setArrastando(null);
    if (!id) return;
    const t = tarefas.find((x) => x.id === id);
    if (!t || partesSP(t.inicio).dia === dia) return;
    executar(() => moverTarefa(id, dia));
  };

  const caixa = (t: TarefaDoCalendario, tamanho = 15) =>
    t.recorrencia ? (
      <Repeat size={tamanho - 3} className="shrink-0 text-texto-suave" aria-label="Repete" />
    ) : (
      <input
        type="checkbox"
        className="size-3.5 shrink-0 accent-[var(--marrom)]"
        checked={t.status === "feito"}
        disabled={pendente}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => executar(() => alterarStatusTarefa(t.id, e.target.checked ? "feito" : "a_fazer"))}
        aria-label={t.status === "feito" ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
      />
    );

  const chip = (o: Ocorrencia<TarefaDoCalendario>, quebrar = false) => {
    const t = o.tarefa;
    const feito = t.status === "feito";
    return (
      <div
        key={`${t.id}-${o.dia}`}
        draggable={o.original}
        onDragStart={() => setArrastando(t.id)}
        onDragEnd={() => setArrastando(null)}
        onClick={(e) => {
          e.stopPropagation();
          abrir(t);
        }}
        title={`${t.titulo}${hora(t) ? ` · ${hora(t)}` : ""}`}
        className={`flex cursor-pointer gap-1 rounded-md ${quebrar ? "items-start py-1 text-xs" : "items-center truncate py-0.5 text-[0.7rem]"} border-l-[3px] bg-creme/70 px-1.5 hover:bg-creme ${feito ? "line-through opacity-50" : ""}`}
        style={{ borderLeftColor: t.categoria_id ? cor.get(t.categoria_id) : COR_PADRAO }}
      >
        {caixa(t, 13)}
        {hora(t) && <span className="numeros shrink-0 text-texto-suave">{partesSP(t.inicio).hora}</span>}
        <span className={quebrar ? "" : "truncate"}>{t.titulo}</span>
        {t.prioridade === "alta" && !feito && <Flag size={10} className="shrink-0 text-status-prejuizo" aria-label="Prioridade alta" />}
      </div>
    );
  };

  const chipAuto = (e: EventoAutomatico, quebrar = false) => {
    const Icone = ICONE_AUTO[e.tipo];
    return (
      <button
        type="button"
        key={e.id}
        onClick={(ev) => {
          ev.stopPropagation();
          setEvento(e);
        }}
        title={[e.titulo, e.detalhe].filter(Boolean).join(" · ")}
        className={`flex w-full gap-1 rounded-md border border-dashed px-1.5 text-left hover:bg-creme ${BORDA_TOM[e.tom]} ${quebrar ? "items-start py-1 text-xs" : "items-center truncate py-0.5 text-[0.7rem]"}`}
      >
        <Icone size={11} className={`mt-0.5 shrink-0 ${corEvento(e)}`} aria-hidden />
        <span className={quebrar ? "" : "truncate"}>{e.titulo}</span>
      </button>
    );
  };

  const itemAuto = (e: EventoAutomatico, comDia = false) => {
    const Icone = ICONE_AUTO[e.tipo];
    return (
      <li key={e.id}>
        <button type="button" onClick={() => setEvento(e)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-calculado">
          <Icone size={15} className={`shrink-0 ${corEvento(e)}`} aria-hidden />
          <span className="min-w-0 flex-1 text-sm">
            <span className="font-medium">{e.titulo}</span>
            <span className="block truncate text-xs text-texto-suave">{[comDia ? diaCurto(e.dia) : null, e.detalhe].filter(Boolean).join(" · ")}</span>
          </span>
        </button>
      </li>
    );
  };

  const itemLista = (o: Ocorrencia<TarefaDoCalendario>) => {
    const t = o.tarefa;
    const feito = t.status === "feito";
    return (
      <li key={`${t.id}-${o.dia}`} className="flex items-center gap-3 px-4 py-2.5">
        {caixa(t)}
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.categoria_id ? cor.get(t.categoria_id) : COR_PADRAO }} aria-hidden />
        <button type="button" onClick={() => abrir(t)} className={`min-w-0 flex-1 text-left text-sm ${feito ? "line-through opacity-60" : ""}`}>
          <span className="font-medium">{t.titulo}</span>
          <span className="block truncate text-xs text-texto-suave">
            {[hora(t) ?? "Dia todo", t.categoria_id ? nomeCat.get(t.categoria_id) : null, t.recorrencia ? RECORRENCIAS.find((r) => r.valor === t.recorrencia)?.rotulo : null].filter(Boolean).join(" · ")}
          </span>
        </button>
        {t.prioridade === "alta" && !feito && <Etiqueta tom="erro">Alta</Etiqueta>}
        {t.status === "fazendo" && <Etiqueta tom="alerta">Fazendo</Etiqueta>}
      </li>
    );
  };

  const doDiaSelecionado = doDia(selecionado);
  const diasDaLista = [...new Set([...porDia.keys(), ...autoPorDia.keys()])].filter((d) => d >= janela.de).sort();

  return (
    <>
      <CabecalhoPagina
        titulo="Agenda"
        descricao="Tarefas, campanhas, posts e compras. Vencimentos de contas, aniversários e metas entram sozinhos."
        acoes={
          <>
            <Botao variante="secundario" onClick={() => setGerirCategorias(true)}>
              <Tags size={16} aria-hidden /> Categorias
            </Botao>
            <Botao onClick={() => abrirNova(selecionado)}>
              <Plus size={16} aria-hidden /> Nova tarefa
            </Botao>
          </>
        }
      />

      <Cartao className="mb-4 border-caramelo">
        <div className="flex items-center justify-between border-b border-linha px-4 py-2.5">
          <h2 className="text-sm font-semibold text-marrom">Hoje · {diaCurto(hoje)}</h2>
          <Botao variante="fantasma" tamanho="sm" onClick={() => abrirNova(hoje)}>
            <Plus size={14} aria-hidden /> Tarefa para hoje
          </Botao>
        </div>
        {hojeTarefas.length === 0 && hojeAutos.length === 0 ? (
          <p className="px-4 py-3 text-sm text-texto-suave">Nada para hoje.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {hojeAutos.map((e) => itemAuto(e))}
            {hojeTarefas.map(itemLista)}
          </ul>
        )}
        {vencidas.length > 0 && (
          <>
            <p className="border-t border-linha bg-status-prejuizo/10 px-4 py-1.5 text-xs font-semibold text-status-prejuizo">Contas vencidas ({vencidas.length})</p>
            <ul className="divide-y divide-linha">{vencidas.slice(0, 5).map((e) => itemAuto(e, true))}</ul>
          </>
        )}
        {proximosVenc.length > 0 && (
          <>
            <p className="border-t border-linha bg-status-abaixo/10 px-4 py-1.5 text-xs font-semibold text-status-abaixo">Vencem nos próximos 7 dias</p>
            <ul className="divide-y divide-linha">{proximosVenc.slice(0, 5).map((e) => itemAuto(e, true))}</ul>
          </>
        )}
      </Cartao>

      {atrasadas.length > 0 && (
        <Cartao className="mb-4 border-status-abaixo/50">
          <p className="border-b border-linha px-4 py-2.5 text-sm font-semibold text-status-abaixo">
            {atrasadas.length} tarefa(s) atrasada(s)
          </p>
          <ul className="divide-y divide-linha">{atrasadas.slice(0, 5).map((t) => itemLista({ tarefa: t, dia: partesSP(t.inicio).dia, original: true }))}</ul>
        </Cartao>
      )}

      <Cartao>
        <div className="flex flex-wrap items-center gap-2 border-b border-linha p-4">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => navegar(-1)} disabled={vista === "lista"} className="rounded-lg p-2 text-texto-suave hover:bg-creme disabled:opacity-30" aria-label="Anterior">
              <ChevronLeft size={18} aria-hidden />
            </button>
            <Botao
              variante="secundario"
              tamanho="sm"
              onClick={() => {
                setFoco(hoje);
                setSelecionado(hoje);
              }}
            >
              Hoje
            </Botao>
            <button type="button" onClick={() => navegar(1)} disabled={vista === "lista"} className="rounded-lg p-2 text-texto-suave hover:bg-creme disabled:opacity-30" aria-label="Próximo">
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
          <h2 className="font-serif text-xl font-semibold text-marrom">{titulo}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className={`${CLASSE_ENTRADA} w-auto!`} value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoria">
              <option value="">Todas as categorias</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-texto-suave">
              <input type="checkbox" className="size-4 accent-[var(--marrom)]" checked={soAbertas} onChange={(e) => setSoAbertas(e.target.checked)} /> Esconder feitas
            </label>
            <div className="flex rounded-lg border border-linha p-0.5" role="group" aria-label="Vista">
              {(
                [
                  ["mes", CalendarDays, "Mês"],
                  ["semana", Rows3, "Semana"],
                  ["lista", List, "Lista"],
                ] as const
              ).map(([v, Icone, r]) => (
                <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${vista === v ? "bg-marrom text-creme" : "text-texto-suave hover:text-texto"}`}>
                  <Icone size={14} aria-hidden /> {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-linha px-4 py-2.5" role="group" aria-label="Tipos de evento">
          {TIPOS.map(({ tipo, rotulo, icone: Icone, cor: c }) => (
            <button
              key={tipo}
              type="button"
              aria-pressed={tipos.has(tipo)}
              onClick={() => alternarTipo(tipo)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${tipos.has(tipo) ? "border-caramelo bg-creme" : "border-linha text-texto-suave opacity-60"}`}
            >
              <Icone size={13} className={c} aria-hidden /> {rotulo}
            </button>
          ))}
        </div>

        {vista === "mes" && (
          <div className="p-2 sm:p-4">
            <div className="grid grid-cols-7 text-center text-[0.68rem] font-semibold uppercase tracking-wider text-texto-suave">
              {SEMANA.map((d) => (
                <div key={d} className="py-1.5">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-linha bg-linha">
              {dias.map((dia) => {
                const lista = porDia.get(dia) ?? [];
                const auto = autoPorDia.get(dia) ?? [];
                const doMes = paraData(dia).getMonth() === dFoco.getMonth();
                const ehHoje = dia === hoje;
                const sel = dia === selecionado;
                return (
                  <div
                    key={dia}
                    role="button"
                    tabIndex={0}
                    aria-label={`${diaCurto(dia)}, ${lista.length} tarefa(s)${auto.length ? `, ${auto.length} lembrete(s)` : ""}`}
                    onClick={() => setSelecionado(dia)}
                    onDoubleClick={() => abrirNova(dia)}
                    onKeyDown={(e) => e.key === "Enter" && setSelecionado(dia)}
                    onDragOver={(e) => arrastando && e.preventDefault()}
                    onDrop={() => soltar(dia)}
                    className={`min-h-14 cursor-pointer p-1 text-left sm:min-h-28 sm:p-1.5 bg-papel ${doMes ? "" : "text-texto-suave/60 [&>div]:opacity-60"} ${sel ? "ring-2 ring-inset ring-caramelo" : ""}`}
                  >
                    <span className={`numeros mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs ${ehHoje ? "bg-marrom font-semibold text-creme" : ""}`}>{paraData(dia).getDate()}</span>
                    <div className="hidden space-y-0.5 sm:block">
                      {auto.slice(0, 2).map((e) => chipAuto(e))}
                      {lista.slice(0, 3 - Math.min(auto.length, 2)).map((o) => chip(o))}
                      {lista.length + auto.length > 3 && <p className="px-1 text-[0.65rem] text-texto-suave">+{lista.length + auto.length - Math.min(auto.length, 2) - Math.min(lista.length, 3 - Math.min(auto.length, 2))} mais</p>}
                    </div>
                    <div className="flex flex-wrap gap-0.5 sm:hidden">
                      {lista.slice(0, 4).map((o) => (
                        <span key={`${o.tarefa.id}-${o.dia}`} className="size-1.5 rounded-full" style={{ background: o.tarefa.categoria_id ? cor.get(o.tarefa.categoria_id) : COR_PADRAO }} aria-hidden />
                      ))}
                      {auto.length > 0 && <span className={`size-1.5 rounded-full border ${auto.some((e) => e.tom === "erro") ? "border-status-prejuizo bg-status-prejuizo" : "border-texto-suave"}`} aria-hidden />}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 hidden text-xs text-texto-suave sm:block">Clique duas vezes num dia para criar uma tarefa. Arraste uma tarefa para mudar o dia.</p>
          </div>
        )}

        {vista === "semana" && (
          <div className="grid gap-px bg-linha sm:grid-cols-7">
            {dias.map((dia) => {
              const lista = porDia.get(dia) ?? [];
              return (
                <div key={dia} onDragOver={(e) => arrastando && e.preventDefault()} onDrop={() => soltar(dia)} className="min-h-24 bg-papel p-2 sm:min-h-72">
                  <div className="mb-2 flex items-center justify-between">
                    <span className={`text-xs font-semibold ${dia === hoje ? "text-marrom" : "text-texto-suave"}`}>{diaCurto(dia)}</span>
                    <button type="button" onClick={() => abrirNova(dia)} className="rounded p-0.5 text-texto-suave hover:bg-creme" aria-label={`Nova tarefa em ${diaCurto(dia)}`}>
                      <Plus size={14} aria-hidden />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {(autoPorDia.get(dia) ?? []).map((e) => chipAuto(e, true))}
                    {lista.map((o) => chip(o, true))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {vista === "lista" &&
          (diasDaLista.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">Nada agendado nos próximos 45 dias.</p>
          ) : (
            <div className="divide-y divide-linha">
              {diasDaLista.map((dia) => {
                const d = doDia(dia);
                return (
                  <section key={dia}>
                    <h3 className={`bg-creme/50 px-4 py-1.5 text-xs font-semibold ${dia === hoje ? "text-marrom" : "text-texto-suave"}`}>{dia === hoje ? `Hoje · ${diaCurto(dia)}` : diaCurto(dia)}</h3>
                    <ul className="divide-y divide-linha">
                      {d.autos.map((e) => itemAuto(e))}
                      {d.tarefas.map(itemLista)}
                    </ul>
                  </section>
                );
              })}
            </div>
          ))}
      </Cartao>

      {vista === "mes" && selecionado !== hoje && (
        <Cartao className="mt-4">
          <div className="flex items-center justify-between border-b border-linha px-4 py-2.5">
            <h3 className="text-sm font-semibold">{diaCurto(selecionado)}</h3>
            <Botao variante="fantasma" tamanho="sm" onClick={() => abrirNova(selecionado)}>
              <Plus size={14} aria-hidden /> Tarefa neste dia
            </Botao>
          </div>
          {doDiaSelecionado.tarefas.length + doDiaSelecionado.autos.length === 0 ? (
            <p className="p-4 text-sm text-texto-suave">Nada neste dia.</p>
          ) : (
            <ul className="divide-y divide-linha">
              {doDiaSelecionado.autos.map((e) => itemAuto(e))}
              {doDiaSelecionado.tarefas.map(itemLista)}
            </ul>
          )}
        </Cartao>
      )}

      <Dialogo aberto={dialogo.aberto} aoFechar={() => setDialogo((d) => ({ ...d, aberto: false }))} titulo={dialogo.tarefa ? "Editar tarefa" : "Nova tarefa"} largura="sm:max-w-2xl">
        {dialogo.aberto && <FormTarefa key={dialogo.tarefa?.id ?? `nova-${dialogo.dia}`} tarefa={dialogo.tarefa} dia={dialogo.dia} categorias={categorias} aoTerminar={fechar} />}
      </Dialogo>
      <Dialogo aberto={evento !== null} aoFechar={() => setEvento(null)} titulo={evento?.titulo ?? ""} descricao={evento ? diaCurto(evento.dia) : undefined}>
        {evento && (
          <div className="space-y-4 text-sm">
            {evento.detalhe && <p className={`font-semibold ${corEvento(evento)}`}>{evento.detalhe}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {evento.acoes.map((a, i) =>
                a.externo ? (
                  <a key={a.href} href={a.href} target="_blank" rel="noopener noreferrer" className={classesBotao(i === evento.acoes.length - 1 ? "primario" : "secundario")}>
                    <ExternalLink size={14} aria-hidden /> {a.rotulo}
                  </a>
                ) : (
                  <Link key={a.href} href={a.href} className={classesBotao(i === evento.acoes.length - 1 ? "primario" : "secundario")}>
                    {a.rotulo}
                  </Link>
                ),
              )}
            </div>
          </div>
        )}
      </Dialogo>
      <Dialogo aberto={gerirCategorias} aoFechar={() => setGerirCategorias(false)} titulo="Categorias de tarefas" descricao="A cor de cada categoria aparece no calendário.">
        <ListaCategorias tipo="tarefa" titulo="Tarefas" categorias={categorias} />
      </Dialogo>
    </>
  );
}
