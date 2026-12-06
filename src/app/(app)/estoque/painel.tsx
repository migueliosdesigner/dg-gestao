"use client";

import { ArrowDownToLine, Boxes, CalendarPlus, ChevronDown, ClipboardCheck, ClipboardList, Copy, LayoutGrid, List, MessageCircle, PackagePlus, Plus, Search, Tag, Trash2, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState, useTransition } from "react";
import { BadgeSituacao, FUNDO_SITUACAO } from "@/components/estoque/badge-situacao";
import { Miniatura } from "@/components/produtos/miniatura";
import { Aviso } from "@/components/ui/aviso";
import { Botao, BotaoLink } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao, CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { AreaTexto, CaixaMarcacao, Campo, CampoMoeda, CLASSE_ENTRADA, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { ResultadoAcao } from "@/lib/acoes";
import type { DadosEstoque, MovimentoHistorico } from "@/lib/dados/estoque";
import { compararTamanhos, type PecaEstoque, type VarianteEstoque } from "@/lib/estoque/painel";
import type { SituacaoEstoque } from "@/lib/estoque/situacao";
import { sugerirReposicao, textoReposicao } from "@/lib/estoque/reposicao";
import { formatarDataHora, formatarMoeda, formatarNumero, reaisParaCentavos } from "@/lib/formatos";
import { linkWhatsAppSemNumero } from "@/lib/whatsapp";
import { ajustarEstoque, alterarMinimo, criarTarefaReposicao, registrarEntrada } from "./acoes";

const ROTULO_TIPO: Record<MovimentoHistorico["tipo"], string> = { entrada: "Entrada", saida: "Saída", ajuste: "Ajuste", devolucao: "Devolução" };

function useExecutar() {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const executar = (fn: () => Promise<ResultadoAcao>, aoSucesso?: () => void) =>
    iniciar(async () => {
      const r = await fn();
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      if (r.ok) aoSucesso?.();
      router.refresh();
    });
  return { executar, pendente };
}

// ---------------------------------------------------------------
// Entrada de mercadoria (várias linhas)
// ---------------------------------------------------------------
interface LinhaEntrada {
  chave: number;
  variante_id: string;
  quantidade: string;
  custo: string;
}

function FormEntrada({ pecas, inicial, aoTerminar }: { pecas: PecaEstoque[]; inicial: string | null; aoTerminar: () => void }) {
  const { executar, pendente } = useExecutar();
  const custoDaVariante = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const p of pecas) for (const v of p.variantes) m.set(v.variante_id, p.custoCompraCentavos ?? null);
    return m;
  }, [pecas]);
  const nova = (id = ""): LinhaEntrada => ({ chave: Math.random(), variante_id: id, quantidade: "1", custo: centavosParaTexto(id ? (custoDaVariante.get(id) ?? null) : null) });
  const [linhas, setLinhas] = useState<LinhaEntrada[]>(() => [nova(inicial ?? "")]);
  const [documento, setDocumento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [atualizarCusto, setAtualizarCusto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const mudar = (chave: number, campo: keyof LinhaEntrada, valor: string) =>
    setLinhas((ls) =>
      ls.map((l) => {
        if (l.chave !== chave) return l;
        if (campo === "variante_id") return { ...l, variante_id: valor, custo: l.custo || centavosParaTexto(custoDaVariante.get(valor) ?? null) };
        return { ...l, [campo]: valor };
      }),
    );

  const totalPecas = linhas.reduce((t, l) => t + (Number.parseInt(l.quantidade, 10) || 0), 0);
  const totalValor = linhas.reduce((t, l) => t + (Number.parseInt(l.quantidade, 10) || 0) * (reaisParaCentavos(l.custo) ?? 0), 0);

  const enviar = () => {
    setErro(null);
    const itens: { variante_id: string; quantidade: number; custo_unitario_centavos: number | null }[] = [];
    for (const [i, l] of linhas.entries()) {
      const q = Number(l.quantidade.trim());
      if (!l.variante_id) return setErro(`Linha ${i + 1}: escolha a peça.`);
      if (!Number.isInteger(q) || q <= 0) return setErro(`Linha ${i + 1}: a quantidade precisa ser um número inteiro maior que zero.`);
      const custo = l.custo.trim() === "" ? null : reaisParaCentavos(l.custo);
      if (l.custo.trim() !== "" && custo === null) return setErro(`Linha ${i + 1}: custo inválido.`);
      itens.push({ variante_id: l.variante_id, quantidade: q, custo_unitario_centavos: custo });
    }
    executar(() => registrarEntrada({ documento, observacao, atualizar_custo: atualizarCusto, itens }), aoTerminar);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Documento" value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="Nº da nota ou pedido do fornecedor" />
        <Campo rotulo="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" />
      </div>
      <div className="space-y-3">
        {linhas.map((l, i) => (
          <div key={l.chave} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-xl border border-linha p-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_8rem_auto]">
            <label className="col-span-2 block text-xs font-semibold sm:col-span-1">
              Peça {i + 1}
              <select className={`${CLASSE_ENTRADA} mt-1`} value={l.variante_id} onChange={(e) => mudar(l.chave, "variante_id", e.target.value)} aria-label={`Peça da linha ${i + 1}`}>
                <option value="">Escolha…</option>
                {pecas.map((p) => (
                  <optgroup key={p.id} label={`${p.nome} (${p.sku})`}>
                    {p.variantes.map((v) => (
                      <option key={v.variante_id} value={v.variante_id}>
                        {v.rotulo} · saldo {v.saldo}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <Campo rotulo="Qtd." inputMode="numeric" value={l.quantidade} onChange={(e) => mudar(l.chave, "quantidade", e.target.value)} className="text-right" />
            <CampoMoeda rotulo="Custo de compra" valor={l.custo} aoMudar={(t) => mudar(l.chave, "custo", t)} />
            <button
              type="button"
              className="mb-1 rounded p-2 text-texto-suave hover:bg-creme hover:text-status-prejuizo disabled:opacity-30"
              aria-label={`Remover linha ${i + 1}`}
              disabled={linhas.length === 1}
              onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        ))}
        <Botao variante="secundario" tamanho="sm" onClick={() => setLinhas((ls) => [...ls, nova()])}>
          <Plus size={14} aria-hidden /> Adicionar linha
        </Botao>
      </div>
      <CaixaMarcacao
        rotulo="Atualizar o custo de compra das peças com o custo desta entrada"
        ajuda="Grava no histórico de preços e gera revisão de preço sugerido. O preço praticado não muda."
        checked={atualizarCusto}
        onChange={(e) => setAtualizarCusto(e.target.checked)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4">
        <p className="text-sm text-texto-suave">
          <span className="numeros font-semibold text-texto">{totalPecas}</span> peça(s) · <span className="numeros font-semibold text-texto">{formatarMoeda(totalValor)}</span> em compras
        </p>
        <div className="flex gap-2">
          <Botao variante="secundario" onClick={aoTerminar}>
            Cancelar
          </Botao>
          <Botao onClick={enviar} carregando={pendente}>
            Registrar entrada
          </Botao>
        </div>
      </div>
      {erro && <p className="text-sm text-erro">{erro}</p>}
    </div>
  );
}

// ---------------------------------------------------------------
// Contagem (ajuste) e mínimo de uma variante
// ---------------------------------------------------------------
function FormAjuste({ peca, variante, aoTerminar }: { peca: PecaEstoque; variante: VarianteEstoque; aoTerminar: () => void }) {
  const { executar, pendente } = useExecutar();
  const [contado, setContado] = useState(String(Math.max(0, variante.saldo)));
  const [minimo, setMinimo] = useState(String(variante.estoque_minimo));
  const [obs, setObs] = useState("");
  const n = Number(contado.trim());
  const valido = contado.trim() !== "" && Number.isInteger(n) && n >= 0;
  const dif = valido ? n - variante.saldo : 0;
  const m = Number(minimo.trim());
  const minimoValido = minimo.trim() !== "" && Number.isInteger(m) && m >= 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-texto-suave">
        {peca.nome} · <span className="font-semibold text-texto">{variante.rotulo}</span> · SKU {variante.sku}
      </p>
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-creme/60 p-3 text-sm">
        <div>
          <p className="text-xs text-texto-suave">No sistema</p>
          <p className="numeros font-serif text-2xl text-marrom">{variante.saldo}</p>
        </div>
        <div>
          <p className="text-xs text-texto-suave">Diferença</p>
          <p className={`numeros font-serif text-2xl ${dif < 0 ? "text-status-prejuizo" : dif > 0 ? "text-status-dentro" : "text-marrom"}`}>{valido ? (dif > 0 ? `+${dif}` : dif) : "—"}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Quantidade contada na loja" inputMode="numeric" value={contado} onChange={(e) => setContado(e.target.value)} erro={!valido ? "Use um número inteiro de zero para cima." : undefined} className="text-right" />
        <Campo rotulo="Estoque mínimo" inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value)} erro={!minimoValido ? "Use um número inteiro de zero para cima." : undefined} ajuda="Abaixo ou igual a isso, a peça vai para Repor." className="text-right" />
      </div>
      <AreaTexto rotulo="Observação" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: peça com defeito, contagem de fim de mês…" />
      <div className="flex flex-wrap justify-end gap-2">
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
        <Botao
          variante="secundario"
          disabled={!minimoValido || m === variante.estoque_minimo}
          carregando={pendente}
          onClick={() => executar(() => alterarMinimo(variante.variante_id, m), aoTerminar)}
        >
          Salvar só o mínimo
        </Botao>
        <Botao
          disabled={!valido}
          carregando={pendente}
          onClick={() =>
            executar(async () => {
              const r = await ajustarEstoque({ variante_id: variante.variante_id, saldo_contado: n, observacao: obs });
              if (r.ok && minimoValido && m !== variante.estoque_minimo) await alterarMinimo(variante.variante_id, m);
              return r;
            }, aoTerminar)
          }
        >
          <ClipboardCheck size={16} aria-hidden /> Confirmar contagem
        </Botao>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------
// Grade cor × tamanho
// ---------------------------------------------------------------
const COBERTURAS = [15, 30, 60] as const;

/** Lista de compras: o que repor, com quantidade sugerida pelo ritmo de saída dos últimos 30 dias. */
function ListaReposicao({ pecas }: { pecas: PecaEstoque[] }) {
  const notificar = useNotificar();
  const [cobertura, setCobertura] = useState<(typeof COBERTURAS)[number]>(30);
  const itens = sugerirReposicao(pecas, { diasHistorico: 30, coberturaDias: cobertura });
  const total = itens.reduce((t, i) => t + i.sugerido, 0);
  const custo = itens.reduce((t, i) => t + (i.custoCentavos ?? 0), 0);
  const semCusto = itens.some((i) => i.custoCentavos === null);
  const texto = textoReposicao(itens);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      notificar({ tipo: "sucesso", texto: "Lista copiada." });
    } catch {
      notificar({ tipo: "erro", texto: "Não deu para copiar neste aparelho." });
    }
  };
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-texto-suave">Estoque para</span>
        {COBERTURAS.map((c) => (
          <button key={c} type="button" aria-pressed={cobertura === c} onClick={() => setCobertura(c)} className={`min-h-10 rounded-lg border px-3 text-xs font-semibold ${cobertura === c ? "border-marrom bg-marrom text-creme" : "border-linha text-texto-suave"}`}>
            {c} dias
          </button>
        ))}
      </div>
      {itens.length === 0 ? (
        <p className="rounded-xl bg-creme/60 p-4 text-texto-suave">Nada para repor: todos os tamanhos e cores têm estoque para {cobertura} dias e estão acima do mínimo.</p>
      ) : (
        <>
          <ul className="max-h-[50vh] divide-y divide-linha overflow-y-auto rounded-xl border border-linha">
            {itens.map((i) => (
              <li key={i.varianteId} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{i.peca}</span>
                  <span className="block text-xs text-texto-suave">
                    {i.rotulo} · tem {i.saldo} · mínimo {i.minimo} · saíram {i.saidas} em 30 dias
                  </span>
                </span>
                <span className="numeros shrink-0 font-serif text-lg font-semibold text-marrom">{i.sugerido} pç</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-texto-suave">
            {formatarNumero(total)} peça(s){custo > 0 ? ` · cerca de ${formatarMoeda(custo)} no custo de compra` : ""}
            {semCusto ? " (algumas peças sem custo cadastrado)" : ""}. É sugestão: ajuste com o fornecedor.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Botao variante="secundario" onClick={copiar}>
              <Copy size={15} aria-hidden /> Copiar lista
            </Botao>
            <a href={linkWhatsAppSemNumero(texto)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-marrom px-4 text-sm font-semibold text-creme hover:opacity-90">
              <MessageCircle size={16} aria-hidden /> Mandar no WhatsApp
            </a>
          </div>
        </>
      )}
    </div>
  );
}

function ordenarTamanhos(ts: string[]) {
  return [...ts].sort(compararTamanhos);
}

function GradePeca({ peca, aoAjustar }: { peca: PecaEstoque; aoAjustar: (v: VarianteEstoque) => void }) {
  const tamanhos = ordenarTamanhos([...new Set(peca.variantes.map((v) => v.tamanho?.trim() || "—"))]);
  const cores = [...new Set(peca.variantes.map((v) => v.cor?.trim() || "—"))];
  const achar = (cor: string, tam: string) => peca.variantes.find((v) => (v.cor?.trim() || "—") === cor && (v.tamanho?.trim() || "—") === tam);
  return (
    <div className="overflow-x-auto">
      <table className="text-xs">
        <thead>
          <tr>
            <th className="px-1.5 py-1 text-left font-semibold text-texto-suave">Cor \ Tam.</th>
            {tamanhos.map((t) => (
              <th key={t} className="px-1.5 py-1 text-center font-semibold text-texto-suave">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cores.map((c) => (
            <tr key={c}>
              <td className="whitespace-nowrap px-1.5 py-1 font-medium">{c}</td>
              {tamanhos.map((t) => {
                const v = achar(c, t);
                return (
                  <td key={t} className="p-0.5 text-center">
                    {v ? (
                      <button
                        type="button"
                        onClick={() => aoAjustar(v)}
                        title={`${v.rotulo}: saldo ${v.saldo}, mínimo ${v.estoque_minimo}. Clique para contar.`}
                        className={`numeros min-w-9 rounded-md px-2 py-1 font-semibold hover:ring-1 hover:ring-caramelo ${FUNDO_SITUACAO[v.situacao]}`}
                      >
                        {v.saldo}
                      </button>
                    ) : (
                      <span className="text-texto-suave/40">·</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------
// Painel
// ---------------------------------------------------------------
export function PainelEstoque({ pecas, resumo, categorias, historico, abrirEntrada = false, varianteInicial = null }: DadosEstoque & { abrirEntrada?: boolean; varianteInicial?: string | null }) {
  const { executar, pendente } = useExecutar();
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState<"" | SituacaoEstoque | "alerta">("");
  const [ativos, setAtivos] = useState(true);
  const [vista, setVista] = useState<"tabela" | "grade">("tabela");
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [entrada, setEntrada] = useState<{ aberto: boolean; variante: string | null }>({ aberto: abrirEntrada && pecas.length > 0, variante: varianteInicial });
  const [ajuste, setAjuste] = useState<{ peca: PecaEstoque; variante: VarianteEstoque } | null>(null);
  const [listaCompras, setListaCompras] = useState(false);

  const termo = busca.trim().toLowerCase();
  const filtradas = pecas.filter(
    (p) =>
      (!ativos || p.ativo) &&
      (termo === "" || p.nome.toLowerCase().includes(termo) || p.sku.toLowerCase().includes(termo) || p.variantes.some((v) => v.sku.toLowerCase().includes(termo) || v.rotulo.toLowerCase().includes(termo))) &&
      (categoria === "" || p.categoria === categoria) &&
      (situacao === "" || (situacao === "alerta" ? p.situacao !== "ok" : p.variantes.some((v) => v.situacao === situacao))),
  );
  const alternar = (id: string) =>
    setAbertas((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const repor = (p: PecaEstoque) => {
    const faltando = p.variantes.filter((v) => v.situacao !== "ok");
    const linhas = faltando.map((v) => `• ${v.rotulo} (${v.sku}): saldo ${v.saldo}, mínimo ${v.estoque_minimo}`).join("\n");
    executar(() => criarTarefaReposicao(p.id, `Repor ${p.nome}`, `Variantes abaixo do mínimo:\n${linhas}`));
  };
  const abrirAjuste = (peca: PecaEstoque, variante: VarianteEstoque) => setAjuste({ peca, variante });
  const alertas = resumo.variantesRepor + resumo.variantesSemEstoque;

  const acoesPeca = (p: PecaEstoque) => (
    <div className="flex justify-end gap-1">
      {p.situacao !== "ok" && (
        <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Criar tarefa para repor ${p.nome}`} title="Criar tarefa de reposição" onClick={() => repor(p)}>
          <CalendarPlus size={15} aria-hidden />
        </button>
      )}
      <button type="button" className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Registrar entrada de ${p.nome}`} title="Registrar entrada" onClick={() => setEntrada({ aberto: true, variante: p.variantes[0]?.variante_id ?? null })}>
        <ArrowDownToLine size={15} aria-hidden />
      </button>
    </div>
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Estoque"
        descricao="Saldo por cor e tamanho, entradas de mercadoria, contagem e alerta de mínimo."
        acoes={
          <>
            <Botao variante="secundario" onClick={() => setListaCompras(true)} disabled={pecas.length === 0}>
              <ClipboardList size={16} aria-hidden /> Lista de compras
            </Botao>
            <BotaoLink href="/estoque/etiquetas" variante="secundario">
              <Tag size={16} aria-hidden /> Etiquetas
            </BotaoLink>
            <BotaoLink href="/produtos/novo" variante="secundario">
              <PackagePlus size={16} aria-hidden /> Nova peça
            </BotaoLink>
            <Botao onClick={() => setEntrada({ aberto: true, variante: null })} disabled={pecas.length === 0}>
              <ArrowDownToLine size={16} aria-hidden /> Registrar entrada
            </Botao>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Peças em estoque" valor={formatarNumero(resumo.pecas)} icone={Boxes} detalhe={`${pecas.filter((p) => p.ativo).length} modelos ativos`} />
        <CartaoKpi rotulo="Valor a custo" valor={formatarMoeda(resumo.valorCustoCentavos)} icone={Wallet} tipo="estimado" detalhe={resumo.semCusto ? `${resumo.semCusto} peça(s) sem custo cadastrado` : "Custo de compra + frete + embalagem"} />
        <CartaoKpi rotulo="Valor a venda" valor={formatarMoeda(resumo.valorVendaCentavos)} tipo="estimado" detalhe="Preço praticado × saldo" />
        <CartaoKpi rotulo="Abaixo do mínimo" valor={formatarNumero(alertas)} destaque={alertas > 0 ? "alerta" : "normal"} detalhe={`${resumo.variantesSemEstoque} sem estoque · ${resumo.variantesRepor} para repor`} />
      </div>

      {alertas > 0 && situacao === "" && (
        <div className="mb-4">
          <Aviso tipo="alerta" titulo={`${alertas} variante(s) no mínimo ou sem estoque`} acoes={<Botao variante="secundario" tamanho="sm" onClick={() => setSituacao("alerta")}>Ver só essas peças</Botao>}>
            Veja a <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setListaCompras(true)}>lista de compras</button> com as quantidades sugeridas, ou use o ícone de calendário em cada peça para criar uma tarefa de reposição.
          </Aviso>
        </div>
      )}

      {pecas.length === 0 ? (
        <EstadoVazio icone={Boxes} titulo="Nenhuma peça com variantes" texto="Cadastre as peças com suas cores e tamanhos em Produtos. Depois registre a entrada da mercadoria aqui para começar o controle de estoque." />
      ) : (
        <Cartao>
          <div className="flex flex-wrap items-center gap-2 border-b border-linha p-4">
            <div className="relative min-w-48 flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
              <input className={`${CLASSE_ENTRADA} pl-9`} placeholder="Buscar peça, SKU, cor ou tamanho…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar no estoque" />
            </div>
            <select className={`${CLASSE_ENTRADA} w-auto!`} value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoria">
              <option value="">Todas as categorias</option>
              {categorias.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select className={`${CLASSE_ENTRADA} w-auto!`} value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)} aria-label="Filtrar por situação">
              <option value="">Todas as situações</option>
              <option value="alerta">Precisa de atenção</option>
              <option value="sem_estoque">Sem estoque</option>
              <option value="repor">Repor</option>
              <option value="ok">Normal</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-texto-suave">
              <input type="checkbox" className="size-4 accent-[var(--marrom)]" checked={ativos} onChange={(e) => setAtivos(e.target.checked)} /> Só ativas
            </label>
            <div className="ml-auto flex rounded-lg border border-linha p-0.5" role="group" aria-label="Modo de exibição">
              {(
                [
                  ["tabela", List, "Tabela"],
                  ["grade", LayoutGrid, "Grade"],
                ] as const
              ).map(([v, Icone, rotulo]) => (
                <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${vista === v ? "bg-marrom text-creme" : "text-texto-suave hover:text-texto"}`}>
                  <Icone size={14} aria-hidden /> {rotulo}
                </button>
              ))}
            </div>
          </div>

          {filtradas.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">Nenhuma peça com esses filtros.</p>
          ) : vista === "grade" ? (
            <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {filtradas.map((p) => (
                <li key={p.id} className={`rounded-xl border border-linha p-3 ${p.ativo ? "" : "opacity-60"}`}>
                  <div className="mb-2 flex items-start gap-3">
                    <Miniatura src={p.foto} nome={p.nome} tamanho={36} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/produtos/${p.id}`} className="block truncate font-semibold hover:underline">
                        {p.nome}
                      </Link>
                      <p className="text-xs text-texto-suave">
                        {p.sku} · saldo <span className="numeros font-semibold text-texto">{p.saldo}</span>
                      </p>
                    </div>
                    <BadgeSituacao situacao={p.situacao} />
                  </div>
                  <GradePeca peca={p} aoAjustar={(v) => abrirAjuste(p, v)} />
                  <div className="mt-2 border-t border-linha pt-2">{acoesPeca(p)}</div>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="hidden md:block">
                <Tabela>
                  <thead>
                    <tr>
                      <Th>Peça e SKU</Th>
                      <Th>Variantes</Th>
                      <Th alinhar="direita">Disp.</Th>
                      <Th alinhar="direita">Mín.</Th>
                      <Th alinhar="direita">Custo</Th>
                      <Th alinhar="direita">Venda</Th>
                      <Th alinhar="direita" title="Entradas e saídas nos últimos 30 dias">
                        Entr./Saíd. 30d
                      </Th>
                      <Th>Status</Th>
                      <Th alinhar="direita">
                        <span className="sr-only">Ações</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtradas.map((p) => {
                      const aberta = abertas.has(p.id);
                      return (
                        <Fragment key={p.id}>
                          <tr className={p.ativo ? "" : "opacity-60"}>
                            <Td>
                              <div className="flex items-center gap-3">
                                <Miniatura src={p.foto} nome={p.nome} tamanho={34} />
                                <div className="min-w-0">
                                  <Link href={`/produtos/${p.id}`} className="font-semibold hover:underline">
                                    {p.nome}
                                  </Link>
                                  <span className="block text-xs text-texto-suave">
                                    {p.sku}
                                    {p.categoria ? ` · ${p.categoria}` : ""}
                                  </span>
                                  {!p.ativo && <Etiqueta>Inativa</Etiqueta>}
                                </div>
                              </div>
                            </Td>
                            <Td>
                              <button type="button" onClick={() => alternar(p.id)} aria-expanded={aberta} className="flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto">
                                {p.variantes.length} {p.variantes.length === 1 ? "variante" : "variantes"}
                                <ChevronDown size={14} className={`transition-transform ${aberta ? "rotate-180" : ""}`} aria-hidden />
                              </button>
                            </Td>
                            <Td alinhar="direita" className={`numeros font-semibold ${p.saldo <= 0 ? "text-status-prejuizo" : ""}`}>
                              {p.saldo}
                            </Td>
                            <Td alinhar="direita" className="numeros text-texto-suave">
                              {p.minimo}
                            </Td>
                            <Td alinhar="direita" className="numeros">
                              {formatarMoeda(p.custoCentavos)}
                            </Td>
                            <Td alinhar="direita" className="numeros">
                              {formatarMoeda(p.precoCentavos)}
                            </Td>
                            <Td alinhar="direita" className="numeros">
                              <span className="text-status-dentro">+{p.entradas}</span> / <span className="text-status-prejuizo">−{p.saidas}</span>
                            </Td>
                            <Td>
                              <BadgeSituacao situacao={p.situacao} />
                            </Td>
                            <Td alinhar="direita">{acoesPeca(p)}</Td>
                          </tr>
                          {aberta &&
                            p.variantes.map((v) => (
                              <tr key={v.variante_id} className="bg-creme/30 text-xs">
                                <Td className="pl-14 text-texto-suave">{v.sku}</Td>
                                <Td className="font-medium">{v.rotulo}</Td>
                                <Td alinhar="direita" className={`numeros font-semibold ${v.saldo <= 0 ? "text-status-prejuizo" : ""}`}>
                                  {v.saldo}
                                </Td>
                                <Td alinhar="direita" className="numeros text-texto-suave">
                                  {v.estoque_minimo}
                                </Td>
                                <Td />
                                <Td />
                                <Td alinhar="direita" className="numeros">
                                  +{v.entradas} / −{v.saidas}
                                </Td>
                                <Td>
                                  <BadgeSituacao situacao={v.situacao} />
                                </Td>
                                <Td alinhar="direita">
                                  <Botao variante="fantasma" tamanho="sm" onClick={() => abrirAjuste(p, v)}>
                                    <ClipboardCheck size={14} aria-hidden /> Contar
                                  </Botao>
                                </Td>
                              </tr>
                            ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </Tabela>
              </div>
              <ul className="divide-y divide-linha md:hidden">
                {filtradas.map((p) => {
                  const aberta = abertas.has(p.id);
                  return (
                    <li key={p.id} className={`p-4 ${p.ativo ? "" : "opacity-60"}`}>
                      <div className="flex gap-3">
                        <Miniatura src={p.foto} nome={p.nome} tamanho={40} />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{p.nome}</p>
                          <p className="text-xs text-texto-suave">
                            {p.sku} · {formatarMoeda(p.precoCentavos)}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <BadgeSituacao situacao={p.situacao} />
                            <span>
                              Disp. <span className="numeros font-semibold">{p.saldo}</span> · mín. {p.minimo}
                            </span>
                          </div>
                        </div>
                        {acoesPeca(p)}
                      </div>
                      <button type="button" onClick={() => alternar(p.id)} aria-expanded={aberta} className="mt-2 flex items-center gap-1 text-xs font-semibold text-texto-suave">
                        {aberta ? "Esconder" : "Ver"} {p.variantes.length} variante(s)
                        <ChevronDown size={14} className={`transition-transform ${aberta ? "rotate-180" : ""}`} aria-hidden />
                      </button>
                      {aberta && (
                        <ul className="mt-2 space-y-1.5">
                          {p.variantes.map((v) => (
                            <li key={v.variante_id}>
                              <button type="button" onClick={() => abrirAjuste(p, v)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${FUNDO_SITUACAO[v.situacao]}`}>
                                <span>
                                  {v.rotulo} <span className="text-xs opacity-70">mín. {v.estoque_minimo}</span>
                                </span>
                                <span className="numeros font-semibold">{v.saldo}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Cartao>
      )}

      <Cartao className="mt-6">
        <CabecalhoCartao titulo="Movimentações recentes" descricao="Entradas, vendas, devoluções e ajustes de contagem. Nada é apagado: cancelar uma venda gera uma devolução." />
        {historico.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Nenhuma movimentação ainda.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {historico.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
                <span className="w-32 shrink-0 text-xs text-texto-suave">{formatarDataHora(h.data)}</span>
                <Etiqueta tom={h.tipo === "saida" ? "erro" : h.tipo === "ajuste" ? "alerta" : "ok"}>{ROTULO_TIPO[h.tipo]}</Etiqueta>
                <span className="min-w-0 flex-1 truncate">
                  {h.peca} <span className="text-texto-suave">· {h.variante}</span>
                  {(h.documento || h.observacao) && <span className="block truncate text-xs text-texto-suave">{[h.documento, h.observacao].filter(Boolean).join(" · ")}</span>}
                </span>
                <span className={`numeros font-semibold ${h.quantidade < 0 ? "text-status-prejuizo" : "text-status-dentro"}`}>{h.quantidade > 0 ? `+${h.quantidade}` : h.quantidade}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Dialogo aberto={entrada.aberto} aoFechar={() => setEntrada({ aberto: false, variante: null })} titulo="Registrar entrada" descricao="Mercadoria que chegou do fornecedor. Soma no saldo de cada cor e tamanho." largura="sm:max-w-3xl">
        <FormEntrada key={`${entrada.variante}-${entrada.aberto}`} pecas={pecas.filter((p) => p.ativo)} inicial={entrada.variante} aoTerminar={() => setEntrada({ aberto: false, variante: null })} />
      </Dialogo>
      <Dialogo aberto={listaCompras} aoFechar={() => setListaCompras(false)} titulo="Lista de compras" descricao="Quanto repor de cada tamanho e cor para o estoque durar, pelo ritmo de saída dos últimos 30 dias (nunca abaixo do mínimo)." largura="sm:max-w-xl">
        {listaCompras && <ListaReposicao pecas={pecas} />}
      </Dialogo>
      <Dialogo aberto={ajuste !== null} aoFechar={() => setAjuste(null)} titulo="Contagem de estoque" descricao="Informe quanto tem de verdade na loja. O sistema lança a diferença como ajuste.">
        {ajuste && <FormAjuste key={ajuste.variante.variante_id} peca={ajuste.peca} variante={ajuste.variante} aoTerminar={() => setAjuste(null)} />}
      </Dialogo>
    </>
  );
}

