"use client";

import { ArrowDownUp, ChevronDown, ChevronUp, Pencil, Power, Search, Shirt, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Miniatura } from "@/components/produtos/miniatura";
import { Simulador, type ProdutoSimulado } from "@/components/produtos/simulador";
import { BadgeStatus } from "@/components/ui/badge-status";
import { Botao, BotaoLink } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CLASSE_ENTRADA, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { montarContextoLoja, type ContextoLojaEntrada, type FormaPagamentoContexto } from "@/lib/financeiro";
import { produtoParaPrecificar } from "@/lib/dados/mapeadores";
import { ROTULO_STATUS, type StatusRentabilidade } from "@/lib/financeiro/status";
import { formatarMoeda, formatarMultiplicador, reaisParaCentavos } from "@/lib/formatos";
import { GRAVIDADE, numerosProduto, type NumerosProduto } from "@/lib/produtos/linhas";
import type { ProdutoDaLista } from "@/lib/dados/produtos";
import { alternarProdutos, atualizarPreco } from "./acoes";

type Coluna = "nome" | "custo" | "encargos" | "sugerido" | "praticado" | "markup" | "lucro" | "status";
type Linha = ProdutoDaLista & { n: NumerosProduto };

interface Props {
  produtos: ProdutoDaLista[];
  entradas: ContextoLojaEntrada;
  formas: (FormaPagamentoContexto & { id: string })[];
  categorias: { id: string; nome: string }[];
  fornecedores: { id: string; nome: string }[];
  /** Filtro de status vindo do link (ex.: alerta do dashboard). */
  statusInicial?: "" | StatusRentabilidade | "problemas";
}

function paraSimulador(p: ProdutoDaLista): ProdutoSimulado {
  return {
    id: p.id,
    nome: p.nome,
    sku: p.sku,
    custo_aquisicao_centavos: p.custo_aquisicao_centavos === null ? null : Number(p.custo_aquisicao_centavos),
    frete_rateado_centavos: Number(p.frete_rateado_centavos),
    embalagem_centavos: Number(p.embalagem_centavos),
    outros_custos_centavos: Number(p.outros_custos_centavos),
    margem_desejada: p.margem_desejada === null ? null : Number(p.margem_desejada),
    preco_praticado_centavos: p.preco_praticado_centavos === null ? null : Number(p.preco_praticado_centavos),
  };
}

/** Célula do preço praticado com edição no lugar (Enter grava, Esc cancela). */
function PrecoEditavel({ linha, aoSalvar }: { linha: Linha; aoSalvar: (centavos: number) => Promise<boolean> }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editando) ref.current?.select();
  }, [editando]);

  const confirmar = async () => {
    const c = reaisParaCentavos(texto);
    if (c === null || c <= 0) return setEditando(false);
    if (c === linha.n.praticado) return setEditando(false);
    setSalvando(true);
    const ok = await aoSalvar(c);
    setSalvando(false);
    if (ok) setEditando(false);
  };

  if (editando)
    return (
      <input
        ref={ref}
        value={texto}
        disabled={salvando}
        inputMode="decimal"
        aria-label={`Novo preço de ${linha.nome}`}
        onChange={(e) => setTexto(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirmar();
          if (e.key === "Escape") setEditando(false);
        }}
        onBlur={() => !salvando && setEditando(false)}
        className={`${CLASSE_ENTRADA} h-8 w-24 px-2 text-right text-sm`}
      />
    );
  return (
    <button
      type="button"
      className="group inline-flex items-center gap-1 rounded px-1 py-0.5 font-semibold hover:bg-creme"
      title="Clique para editar o preço"
      onClick={(e) => {
        e.stopPropagation();
        setTexto(centavosParaTexto(linha.n.praticado));
        setEditando(true);
      }}
    >
      {formatarMoeda(linha.n.praticado)}
      <Pencil size={11} className="opacity-0 transition group-hover:opacity-60" aria-hidden />
    </button>
  );
}

export function TabelaProdutos({ produtos, entradas, formas, categorias, fornecedores, statusInicial = "" }: Props) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState<"" | StatusRentabilidade | "problemas">(statusInicial);
  const [categoria, setCategoria] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [situacao, setSituacao] = useState<"ativos" | "inativos" | "todos">("ativos");
  const [ordem, setOrdem] = useState<{ coluna: Coluna; asc: boolean }>({ coluna: "nome", asc: true });
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [ativoId, setAtivoId] = useState<string | null>(null);
  const [simuladorMovel, setSimuladorMovel] = useState(false);
  const [filtrosMovel, setFiltrosMovel] = useState(false);

  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const linhas: Linha[] = useMemo(() => produtos.map((p) => ({ ...p, n: numerosProduto(produtoParaPrecificar(p), ctx) })), [produtos, ctx]);

  const termo = busca.trim().toLowerCase();
  const visiveis = useMemo(() => {
    const filtradas = linhas.filter(
      (l) =>
        (termo === "" || l.nome.toLowerCase().includes(termo) || l.sku.toLowerCase().includes(termo) || (l.colecao ?? "").toLowerCase().includes(termo)) &&
        (status === "" || (status === "problemas" ? l.n.status === "prejuizo" || l.n.status === "abaixo_margem" : l.n.status === status)) &&
        (categoria === "" || (categoria === "sem" ? !l.categoria_id : l.categoria_id === categoria)) &&
        (fornecedor === "" || (fornecedor === "sem" ? !l.fornecedor_id : l.fornecedor_id === fornecedor)) &&
        (situacao === "todos" || (situacao === "ativos" ? l.ativo : !l.ativo)),
    );
    const valor = (l: Linha): number | string | null => {
      switch (ordem.coluna) {
        case "nome":
          return l.nome.toLowerCase();
        case "custo":
          return l.n.custoPeca;
        case "encargos":
          return l.n.encargos;
        case "sugerido":
          return l.n.sugerido;
        case "praticado":
          return l.n.praticado;
        case "markup":
          return l.n.markup;
        case "lucro":
          return l.n.lucro;
        case "status":
          return GRAVIDADE[l.n.status];
      }
    };
    return [...filtradas].sort((a, b) => {
      const va = valor(a);
      const vb = valor(b);
      if (va === null && vb === null) return 0;
      if (va === null) return 1; // vazios sempre no fim
      if (vb === null) return -1;
      const c = typeof va === "string" ? va.localeCompare(vb as string, "pt-BR") : va - (vb as number);
      return ordem.asc ? c : -c;
    });
  }, [linhas, termo, status, categoria, fornecedor, situacao, ordem]);

  const ativo = linhas.find((l) => l.id === ativoId) ?? visiveis[0] ?? null;
  const todosMarcados = visiveis.length > 0 && visiveis.every((l) => selecionados.has(l.id));
  const filtrosAtivos = [status, categoria, fornecedor].filter(Boolean).length + (situacao !== "ativos" ? 1 : 0);

  const limparFiltros = () => {
    setBusca("");
    setStatus("");
    setCategoria("");
    setFornecedor("");
    setSituacao("todos");
  };
  // Quando nada aparece, diz o que está escondendo as peças (antes só dizia "nenhum produto").
  const motivosOcultos = useMemo(() => {
    if (visiveis.length > 0) return [];
    const m: string[] = [];
    const inativos = linhas.filter((l) => !l.ativo).length;
    if (situacao === "ativos" && inativos > 0) m.push(`${inativos} ${inativos === 1 ? "está desativado" : "estão desativados"}`);
    if (situacao === "inativos" && inativos < linhas.length) m.push("o filtro mostra só desativados");
    if (termo) m.push(`a busca "${busca.trim()}"`);
    if (status) m.push("o filtro de situação do preço");
    if (categoria) m.push("o filtro de categoria");
    if (fornecedor) m.push("o filtro de fornecedor");
    return m;
  }, [visiveis.length, linhas, situacao, termo, busca, status, categoria, fornecedor]);

  const ordenar = (coluna: Coluna) => setOrdem((o) => ({ coluna, asc: o.coluna === coluna ? !o.asc : coluna === "nome" }));
  const marcar = (id: string) =>
    setSelecionados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const marcarTodos = () => setSelecionados(todosMarcados ? new Set() : new Set(visiveis.map((l) => l.id)));

  const salvarPreco = async (linha: Linha, centavos: number) => {
    const r = await atualizarPreco({ id: linha.id, preco_praticado_centavos: centavos, preco_esperado_centavos: linha.n.praticado });
    notificar(r.ok ? { tipo: "sucesso", texto: `${linha.nome}: ${formatarMoeda(centavos)}. ${r.mensagem ?? ""}` } : { tipo: "erro", texto: r.erro });
    if (r.ok) router.refresh();
    return r.ok;
  };
  const aplicarDoSimulador = (centavos: number) => {
    if (!ativo) return;
    const de = formatarMoeda(ativo.n.praticado);
    if (!window.confirm(`Mudar o preço de "${ativo.nome}" de ${de} para ${formatarMoeda(centavos)}?`)) return;
    iniciar(async () => {
      await salvarPreco(ativo, centavos);
    });
  };
  const alternarSelecionados = (ativar: boolean) =>
    iniciar(async () => {
      const r = await alternarProdutos([...selecionados], ativar);
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      if (r.ok) setSelecionados(new Set());
      router.refresh();
    });

  const cab = (coluna: Coluna, children: string, direita = false) => (
    <th key={coluna} scope="col" className={`whitespace-nowrap border-b border-linha bg-creme/60 px-3 py-2.5 text-[0.68rem] font-semibold uppercase tracking-wide text-texto-suave ${direita ? "text-right" : "text-left"}`} aria-sort={ordem.coluna === coluna ? (ordem.asc ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => ordenar(coluna)} className="inline-flex items-center gap-1 uppercase hover:text-texto">
        {children}
        {ordem.coluna === coluna ? ordem.asc ? <ChevronUp size={12} aria-hidden /> : <ChevronDown size={12} aria-hidden /> : <ArrowDownUp size={11} className="opacity-40" aria-hidden />}
      </button>
    </th>
  );

  const filtros = (
    <>
      <select className={`${CLASSE_ENTRADA} xl:w-auto`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filtrar por status">
        <option value="">Todos os status</option>
        <option value="problemas">Precisam de atenção</option>
        {(Object.keys(ROTULO_STATUS) as StatusRentabilidade[]).map((s) => (
          <option key={s} value={s}>
            {ROTULO_STATUS[s]}
          </option>
        ))}
      </select>
      <select className={`${CLASSE_ENTRADA} xl:w-auto`} value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoria">
        <option value="">Todas as categorias</option>
        <option value="sem">Sem categoria</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </select>
      <select className={`${CLASSE_ENTRADA} xl:w-auto`} value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} aria-label="Filtrar por fornecedor">
        <option value="">Todos os fornecedores</option>
        <option value="sem">Sem fornecedor</option>
        {fornecedores.map((f) => (
          <option key={f.id} value={f.id}>
            {f.nome}
          </option>
        ))}
      </select>
      <select className={`${CLASSE_ENTRADA} xl:w-auto`} value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)} aria-label="Filtrar por situação">
        <option value="ativos">Ativos</option>
        <option value="inativos">Inativos</option>
        <option value="todos">Todos</option>
      </select>
    </>
  );

  if (produtos.length === 0)
    return (
      <EstadoVazio
        icone={Shirt}
        titulo="Nenhum produto cadastrado"
        texto="Cadastre a primeira peça ou importe a sua planilha de precificação. O preço sugerido aparece na hora."
        itens={["Novo produto: botão no alto da página", "Importar planilha: em Configurações"]}
      />
    );

  return (
    <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <Cartao className="min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-linha p-3">
          <div className="relative min-w-52 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
            <input className={`${CLASSE_ENTRADA} pl-9`} placeholder="Buscar por peça, SKU ou coleção…" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar produto" />
          </div>
          <div className="hidden flex-wrap gap-2 xl:flex">{filtros}</div>
          <Botao variante="secundario" className="xl:hidden" onClick={() => setFiltrosMovel(true)}>
            <SlidersHorizontal size={15} aria-hidden /> Filtros{filtrosAtivos > 0 && ` (${filtrosAtivos})`}
          </Botao>
        </div>

        {selecionados.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-linha bg-caramelo/15 px-3 py-2 text-sm">
            <span className="font-semibold">
              {selecionados.size} {selecionados.size === 1 ? "selecionado" : "selecionados"}
            </span>
            <BotaoLink tamanho="sm" href={`/produtos/reajuste?ids=${[...selecionados].join(",")}`}>
              Reajustar preços
            </BotaoLink>
            <Botao tamanho="sm" variante="secundario" disabled={pendente} onClick={() => alternarSelecionados(false)}>
              <Power size={13} aria-hidden /> Desativar
            </Botao>
            <Botao tamanho="sm" variante="secundario" disabled={pendente} onClick={() => alternarSelecionados(true)}>
              Reativar
            </Botao>
            <button type="button" className="ml-auto inline-flex items-center gap-1 text-xs text-texto-suave hover:text-texto" onClick={() => setSelecionados(new Set())}>
              <X size={13} aria-hidden /> Limpar
            </button>
          </div>
        )}

        {visiveis.length === 0 ? (
          <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-texto-suave">
            <p>
              {produtos.length === 1 ? "Sua peça está escondida" : `Suas ${produtos.length} peças estão escondidas`} pelos filtros
              {motivosOcultos.length > 0 && `: ${motivosOcultos.join(", ")}`}.
            </p>
            <Botao variante="secundario" onClick={limparFiltros}>
              <X size={14} aria-hidden /> Mostrar todas
            </Botao>
          </div>
        ) : (
          <>
            {/* Computador */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="w-10 border-b border-linha bg-creme/60 px-3">
                      <input type="checkbox" checked={todosMarcados} onChange={marcarTodos} aria-label="Selecionar todos os produtos visíveis" className="size-4 accent-marrom" />
                    </th>
                    {cab("nome", "Mercadoria")}
                    {cab("custo", "Custo", true)}
                    {cab("encargos", "Fixo + taxas", true)}
                    {cab("sugerido", "Sugerido", true)}
                    {cab("praticado", "Praticado", true)}
                    {cab("markup", "Markup", true)}
                    {cab("lucro", "Lucro/peça", true)}
                    {cab("status", "Status")}
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((l) => {
                    const sel = ativo?.id === l.id;
                    return (
                      <tr
                        key={l.id}
                        onClick={() => {
                          setAtivoId(l.id);
                          if (!window.matchMedia("(min-width: 1536px)").matches) setSimuladorMovel(true);
                        }}
                        className={`cursor-pointer border-b border-linha last:border-0 ${sel ? "bg-caramelo/15" : "hover:bg-creme/50"} ${l.ativo ? "" : "opacity-60"}`}
                      >
                        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selecionados.has(l.id)} onChange={() => marcar(l.id)} aria-label={`Selecionar ${l.nome}`} className="size-4 accent-marrom" />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex min-w-52 items-center gap-3">
                            <Miniatura src={l.foto} nome={l.nome} tamanho={34} />
                            <div className="min-w-0">
                              <Link href={`/produtos/${l.id}`} onClick={(e) => e.stopPropagation()} className="line-clamp-2 font-semibold hover:underline">
                                {l.nome}
                              </Link>
                              <p className="text-xs text-texto-suave">
                                {l.sku}
                                {!l.ativo && " · inativo"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="numeros px-3 py-2 text-right">{formatarMoeda(l.n.custoPeca)}</td>
                        <td className="numeros px-3 py-2 text-right text-texto-suave">{formatarMoeda(l.n.encargos)}</td>
                        <td className="numeros px-3 py-2 text-right text-texto-suave">{formatarMoeda(l.n.sugerido)}</td>
                        <td className="numeros px-3 py-2 text-right">
                          <PrecoEditavel linha={l} aoSalvar={(c) => salvarPreco(l, c)} />
                        </td>
                        <td className="numeros px-3 py-2 text-right">{formatarMultiplicador(l.n.markup)}</td>
                        <td className={`numeros px-3 py-2 text-right font-semibold ${(l.n.lucro ?? 0) < 0 ? "text-status-prejuizo" : ""}`}>{formatarMoeda(l.n.lucro)}</td>
                        <td className="px-3 py-2">
                          <BadgeStatus status={l.n.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Celular */}
            <ul className="divide-y divide-linha md:hidden">
              {visiveis.map((l) => (
                <li key={l.id} className={`flex gap-3 p-3 ${l.ativo ? "" : "opacity-60"}`}>
                  <input type="checkbox" checked={selecionados.has(l.id)} onChange={() => marcar(l.id)} aria-label={`Selecionar ${l.nome}`} className="mt-1 size-4 shrink-0 accent-marrom" />
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 gap-3 text-left"
                    onClick={() => {
                      setAtivoId(l.id);
                      setSimuladorMovel(true);
                    }}
                  >
                    <Miniatura src={l.foto} nome={l.nome} tamanho={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{l.nome}</p>
                      <p className="text-xs text-texto-suave">{l.sku}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="numeros">
                          <span className="text-texto-suave">Preço </span>
                          <strong>{formatarMoeda(l.n.praticado)}</strong>
                        </span>
                        <span className="numeros">
                          <span className="text-texto-suave">Sug. </span>
                          {formatarMoeda(l.n.sugerido)}
                        </span>
                        <span className="numeros">
                          <span className="text-texto-suave">Lucro </span>
                          {formatarMoeda(l.n.lucro)}
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <BadgeStatus status={l.n.status} />
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="border-t border-linha px-3 py-2 text-xs text-texto-suave">
          {visiveis.length} de {produtos.length} produtos · valores estimados pelo cadastro · clique numa linha para simular ou no preço para editar
        </p>
      </Cartao>

      {/* Simulador fixo ao lado no computador grande */}
      <Cartao className="hidden p-5 2xl:sticky 2xl:top-6 2xl:block">
        {ativo ? (
          <>
            <Simulador key={`${ativo.id}-${ativo.preco_praticado_centavos}`} produto={paraSimulador(ativo)} entradas={entradas} formas={formas} aoAplicar={aplicarDoSimulador} aplicando={pendente} />
            <Link href={`/produtos/${ativo.id}`} className="mt-3 block text-center text-xs font-semibold text-texto-suave hover:text-texto">
              Abrir cadastro completo
            </Link>
          </>
        ) : (
          <p className="text-sm text-texto-suave">Clique em uma linha para simular.</p>
        )}
      </Cartao>
      <Dialogo aberto={simuladorMovel && !!ativo} aoFechar={() => setSimuladorMovel(false)} titulo="Simular preço" largura="sm:max-w-md">
        {ativo && (
          <>
            <Simulador key={`m-${ativo.id}-${ativo.preco_praticado_centavos}`} produto={paraSimulador(ativo)} entradas={entradas} formas={formas} aoAplicar={aplicarDoSimulador} aplicando={pendente} />
            <BotaoLink variante="fantasma" href={`/produtos/${ativo.id}`} className="mt-2 w-full">
              Abrir cadastro completo
            </BotaoLink>
          </>
        )}
      </Dialogo>
      <Dialogo aberto={filtrosMovel} aoFechar={() => setFiltrosMovel(false)} titulo="Filtros">
        <div className="flex flex-col gap-3">
          {filtros}
          <Botao onClick={() => setFiltrosMovel(false)}>Ver {visiveis.length} produtos</Botao>
        </div>
      </Dialogo>
    </div>
  );
}
