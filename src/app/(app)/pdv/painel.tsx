"use client";

import { Banknote, Check, ChevronDown, CreditCard, LayoutGrid, List, MessageCircle, Minus, PackagePlus, PauseCircle, Plus, QrCode, Search, Shirt, ShoppingBag, Trash2, UserPlus, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { FormCliente } from "@/app/(app)/clientes/painel";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CaixaMarcacao, CampoMoeda, CLASSE_ENTRADA, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { compararTamanhos, type PecaEstoque, type VarianteEstoque } from "@/lib/estoque/painel";
import { montarContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import { descontoPercentual, resumirCarrinho, type ItemCarrinho } from "@/lib/pdv/carrinho";
import { aceitaParcelas, planejarPagamento } from "@/lib/pdv/pagamentos";
import { combinaBusca, normalizarBusca } from "@/lib/texto";
import { linkWhatsApp, linkWhatsAppSemNumero } from "@/lib/whatsapp";
import { confirmarVenda, consultarVenda } from "./acoes";

export interface DadosPdv {
  entradas: ContextoLojaEntrada;
  imposto: number;
  formas: { id: string; nome: string; taxa: number; taxaFixaCentavos: number }[];
  canais: { id: string; nome: string; taxa: number; comissao: number }[];
  formaPadrao: string | null;
  canalPadrao: string | null;
  pecas: PecaEstoque[];
  clientes: { id: string; nome: string; telefone: string | null }[];
  /** Vales-troca com saldo (devoluções que viraram crédito). */
  vales: { id: string; rotulo: string; saldoCentavos: number; clienteId: string | null }[];
  /** Vale vindo da tela de troca (?vale=…): já entra aplicado. */
  valeInicial: string | null;
}

/** Outra forma de pagamento na mesma venda (o restante fica na forma principal). */
interface ParteExtra {
  chave: string;
  formaId: string;
  valorTexto: string;
  parcelas: number;
}

interface LinhaCarrinho extends ItemCarrinho {
  produto_id: string;
  /** Texto do preço e do desconto como digitado (em reais). */
  precoTexto: string;
  descontoTexto: string;
}

/** O que fica guardado no aparelho para não perder a venda se a página recarregar. */
interface Rascunho {
  itens: LinhaCarrinho[];
  formaId: string;
  canalId: string;
  clienteId: string;
  modoDesconto: "reais" | "percentual";
  descontoTexto: string;
  observacoes: string;
  chave: string;
  salvoEm: number;
  parcelas?: number;
  extras?: ParteExtra[];
  valeId?: string | null;
}
interface VendaEmEspera {
  id: string;
  rotulo: string;
  salvoEm: number;
  rascunho: Rascunho;
}

const CHAVE_RASCUNHO = "dg-pdv-rascunho-v1";
const CHAVE_ESPERA = "dg-pdv-espera-v1";
const CHAVE_RECENTES = "dg-pdv-recentes-v1";
const CHAVE_VISTA = "dg-pdv-vista";
const LIMITE_LISTA = 60;
/** Hora atual (fora do render: só em eventos e efeitos). */
const agora = () => Date.now();
const VALIDADE_RASCUNHO_MS = 1000 * 60 * 60 * 24 * 3; // 3 dias

function lerJson<T>(chave: string): T | null {
  try {
    const t = localStorage.getItem(chave);
    return t ? (JSON.parse(t) as T) : null;
  } catch {
    return null;
  }
}
function gravarJson(chave: string, valor: unknown) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // aparelho sem espaço ou em modo privado: segue sem guardar
  }
}

/** Ícone por nome da forma de pagamento (só visual). */
function iconeForma(nome: string) {
  const n = normalizarBusca(nome);
  if (n.includes("pix")) return QrCode;
  if (n.includes("dinheiro")) return Banknote;
  if (n.includes("credito") || n.includes("debito") || n.includes("cartao")) return CreditCard;
  return Wallet;
}
const ehDinheiro = (nome: string | undefined) => !!nome && normalizarBusca(nome).includes("dinheiro");

function FotoPeca({ src, nome, className = "" }: { src: string | null; nome: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- URL assinada e temporária do Storage privado
    <img src={src} alt="" loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <div className={`flex items-center justify-center bg-creme text-texto-suave ${className}`} aria-hidden>
      <Shirt size={28} strokeWidth={1.4} />
      <span className="sr-only">{nome}</span>
    </div>
  );
}

// ---------------------------------------------------------------
// Seletor de cor e tamanho (folha de baixo no celular)
// ---------------------------------------------------------------
function SeletorVariante({
  peca,
  noCarrinho,
  aoEscolher,
  aoFechar,
}: {
  peca: PecaEstoque | null;
  noCarrinho: Map<string, number>;
  aoEscolher: (p: PecaEstoque, v: VarianteEstoque, qtd: number) => void;
  aoFechar: () => void;
}) {
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [qtd, setQtd] = useState(1);
  const variantes = peca?.variantes.filter((v) => v.ativo) ?? [];
  const cores = [...new Set(variantes.map((v) => v.cor?.trim() || ""))];
  const v = variantes.find((x) => x.variante_id === escolhida) ?? null;
  const disponivel = v ? v.saldo - (noCarrinho.get(v.variante_id) ?? 0) : 0;
  const semNada = variantes.every((x) => x.saldo <= 0);

  return (
    <Dialogo aberto={!!peca} aoFechar={aoFechar} titulo={peca?.nome ?? ""} descricao={peca ? `${peca.sku} · ${peca.precoCentavos === null ? "sem preço" : formatarMoeda(peca.precoCentavos)}` : undefined} largura="sm:max-w-md">
      {peca && (
        <div className="space-y-4">
          {semNada && (
            <Aviso tipo="alerta" titulo="Sem unidades no estoque">
              Esta peça foi cadastrada, mas nenhuma quantidade entrou no estoque.{" "}
              <Link href={`/estoque?entrada=1&peca=${peca.id}`} className="font-semibold underline">
                Dar entrada agora
              </Link>
            </Aviso>
          )}
          {cores.map((cor) => (
            <div key={cor || "sem-cor"}>
              {cores.length > 1 || cor ? <p className="mb-2 text-sm font-semibold">{cor || "Sem cor"}</p> : <p className="mb-2 text-sm font-semibold">Tamanho</p>}
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {variantes
                  .filter((x) => (x.cor?.trim() || "") === cor)
                  .sort((a, b) => compararTamanhos(a.tamanho, b.tamanho))
                  .map((x) => {
                    const livre = x.saldo - (noCarrinho.get(x.variante_id) ?? 0);
                    const sel = escolhida === x.variante_id;
                    return (
                      <button
                        key={x.variante_id}
                        type="button"
                        disabled={livre <= 0}
                        aria-pressed={sel}
                        onClick={() => {
                          setEscolhida(x.variante_id);
                          setQtd(1);
                        }}
                        className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-1 text-center transition-colors duration-150 disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-55 ${
                          sel ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel hover:border-caramelo"
                        }`}
                      >
                        <span className="text-base font-semibold leading-tight">{x.tamanho || x.sku}</span>
                        <span className={`text-[0.7rem] ${sel ? "text-creme/85" : livre <= 0 ? "text-status-prejuizo" : "text-texto-suave"}`}>{livre <= 0 ? (x.saldo <= 0 ? "sem estoque" : "todas no carrinho") : `${livre} disp.`}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          {variantes.some((x) => x.saldo <= 0) && !semNada && <p className="text-xs text-texto-suave">Tamanhos apagados estão sem estoque. Para vender, dê entrada em Estoque ou faça a contagem.</p>}

          <div className="sticky bottom-0 -mx-5 -mb-4 flex items-center gap-3 border-t border-linha bg-papel px-5 py-3">
            <div className="flex h-12 items-center rounded-xl border border-linha" aria-label="Quantidade">
              <button type="button" className="flex size-12 items-center justify-center text-texto-suave disabled:opacity-40" onClick={() => setQtd((q) => Math.max(1, q - 1))} disabled={!v || qtd <= 1} aria-label="Diminuir">
                <Minus size={18} aria-hidden />
              </button>
              <span className="numeros w-8 text-center text-lg font-semibold">{qtd}</span>
              <button type="button" className="flex size-12 items-center justify-center text-texto-suave disabled:opacity-40" onClick={() => setQtd((q) => q + 1)} disabled={!v || qtd >= disponivel} aria-label="Aumentar">
                <Plus size={18} aria-hidden />
              </button>
            </div>
            <Botao className="h-12 flex-1 text-base" disabled={!v || disponivel <= 0} onClick={() => v && aoEscolher(peca, v, qtd)}>
              {v ? `Adicionar ${v.tamanho || ""}`.trim() : "Escolha o tamanho"}
            </Botao>
          </div>
        </div>
      )}
    </Dialogo>
  );
}

// ---------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------
function Catalogo({
  pecas,
  noCarrinho,
  recentes,
  aoTocar,
  aoCodigo,
}: {
  pecas: PecaEstoque[];
  noCarrinho: Map<string, number>;
  recentes: string[];
  aoTocar: (p: PecaEstoque) => void;
  aoCodigo: (codigo: string) => boolean;
}) {
  const [busca, setBusca] = useState("");
  const [vista, setVistaEstado] = useState<"grade" | "lista">("grade");
  // Preferência de exibição guardada no aparelho (lida depois de abrir, para não divergir do servidor)
  useEffect(() => {
    if (localStorage.getItem(CHAVE_VISTA) === "lista") queueMicrotask(() => setVistaEstado("lista"));
  }, []);
  const setVista = (v: "grade" | "lista") => {
    setVistaEstado(v);
    try {
      localStorage.setItem(CHAVE_VISTA, v);
    } catch {
      // sem localStorage: vale só agora
    }
  };
  const filtradas = useMemo(
    () =>
      busca.trim()
        ? pecas.filter((p) => combinaBusca(busca, [p.nome, p.sku, p.categoria, ...p.variantes.flatMap((v) => [v.sku, v.cor, v.tamanho])]))
        : [...pecas].sort((a, b) => Number(b.saldo > 0) - Number(a.saldo > 0) || a.nome.localeCompare(b.nome, "pt-BR")),
    [busca, pecas],
  );
  const atalhos = busca.trim() ? [] : recentes.map((id) => pecas.find((p) => p.id === id)).filter((p): p is PecaEstoque => !!p && p.saldo > 0).slice(0, 8);
  const qtdNoCarrinho = (p: PecaEstoque) => p.variantes.reduce((t, v) => t + (noCarrinho.get(v.variante_id) ?? 0), 0);

  return (
    <div className="min-w-0">
      <div className="sticky top-[calc(3.25rem+env(safe-area-inset-top))] z-20 -mx-4 bg-creme/95 px-4 pb-3 pt-1 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:mx-0 lg:px-0">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
            <input
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              className={`${CLASSE_ENTRADA} h-12 rounded-xl pl-11 text-base`}
              placeholder="Buscar peça, código, cor ou tamanho"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              aria-label="Buscar peça para vender"
              onKeyDown={(e) => {
                // Leitor de código de barras ou código digitado: código exato + Enter adiciona direto
                if (e.key === "Enter" && busca.trim() && aoCodigo(busca.trim())) setBusca("");
              }}
            />
            {busca && (
              <button type="button" onClick={() => setBusca("")} className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center text-texto-suave" aria-label="Limpar busca">
                <X size={16} aria-hidden />
              </button>
            )}
          </div>
          <div className="flex rounded-xl border border-linha bg-papel p-1" role="group" aria-label="Modo de exibição">
            {(["grade", "lista"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={vista === m} onClick={() => setVista(m)} aria-label={m === "grade" ? "Ver em grade com fotos" : "Ver em lista"} className={`flex size-10 items-center justify-center rounded-lg ${vista === m ? "bg-marrom text-creme" : "text-texto-suave"}`}>
                {m === "grade" ? <LayoutGrid size={17} aria-hidden /> : <List size={17} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
        {atalhos.length > 0 && (
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Vendidas recentemente">
            {atalhos.map((p) => (
              <button key={p.id} type="button" onClick={() => aoTocar(p)} className="flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-linha bg-papel py-1 pl-1 pr-3 text-sm font-semibold">
                <FotoPeca src={p.foto} nome={p.nome} className="size-8 rounded-full" />
                {p.nome}
              </button>
            ))}
          </div>
        )}
      </div>

      {pecas.length === 0 ? (
        <EstadoVazio icone={ShoppingBag} titulo="Nenhuma peça para vender" texto="Cadastre a primeira peça com tamanhos e quantidades. Ela aparece aqui na hora." itens={["Peças e preços → Nova peça"]} />
      ) : filtradas.length === 0 ? (
        <p className="p-6 text-center text-sm text-texto-suave">Nenhuma peça encontrada para “{busca.trim()}”.</p>
      ) : vista === "grade" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {filtradas.slice(0, LIMITE_LISTA).map((p) => {
            const n = qtdNoCarrinho(p);
            return (
              <li key={p.id}>
                <button type="button" onClick={() => aoTocar(p)} className={`group relative flex w-full flex-col overflow-hidden rounded-xl border bg-papel text-left transition-colors duration-150 ${n ? "border-marrom" : "border-linha hover:border-caramelo"} ${p.saldo <= 0 ? "opacity-70" : ""}`}>
                  <FotoPeca src={p.foto} nome={p.nome} className="aspect-[4/5] w-full" />
                  {n > 0 && <span className="numeros absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-marrom text-xs font-semibold text-creme">{n}</span>}
                  <span className="flex flex-1 flex-col gap-0.5 p-2.5">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{p.nome}</span>
                    <span className="numeros font-serif text-lg font-semibold text-marrom">{p.precoCentavos === null ? <span className="font-sans text-xs text-status-abaixo">Sem preço</span> : formatarMoeda(p.precoCentavos)}</span>
                    <span className={`text-xs ${p.saldo <= 0 ? "font-semibold text-status-prejuizo" : "text-texto-suave"}`}>{p.saldo <= 0 ? "Sem estoque" : `${p.saldo} em estoque`}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y divide-linha overflow-hidden rounded-xl border border-linha bg-papel">
          {filtradas.slice(0, LIMITE_LISTA).map((p) => {
            const n = qtdNoCarrinho(p);
            const tamanhos = p.variantes.filter((v) => v.ativo && v.saldo > 0).sort((a, b) => compararTamanhos(a.tamanho, b.tamanho));
            return (
              <li key={p.id}>
                <button type="button" onClick={() => aoTocar(p)} className="flex min-h-16 w-full items-center gap-3 p-3 text-left hover:bg-creme/50">
                  <FotoPeca src={p.foto} nome={p.nome} className="size-12 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.nome}</span>
                    <span className="block truncate text-xs text-texto-suave">
                      {p.saldo <= 0 ? <span className="font-semibold text-status-prejuizo">Sem estoque</span> : tamanhos.map((v) => `${v.tamanho || v.cor || v.sku} (${v.saldo})`).join(" · ")}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="numeros block font-serif text-lg font-semibold text-marrom">{p.precoCentavos === null ? "—" : formatarMoeda(p.precoCentavos)}</span>
                    {n > 0 && <span className="text-xs font-semibold text-marrom">{n} no carrinho</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {filtradas.length > LIMITE_LISTA && <p className="p-3 text-center text-xs text-texto-suave">Mostrando {LIMITE_LISTA} de {filtradas.length}. Refine a busca.</p>}
    </div>
  );
}

// ---------------------------------------------------------------
// Painel
// ---------------------------------------------------------------
export function PainelPdv({ entradas, imposto, formas, canais, formaPadrao, canalPadrao, pecas, clientes: clientesIniciais, vales, valeInicial }: DadosPdv) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const [itens, setItens] = useState<LinhaCarrinho[]>([]);
  const [formaId, setFormaId] = useState(formaPadrao ?? "");
  const [canalId, setCanalId] = useState(canalPadrao ?? "");
  const [clienteId, setClienteId] = useState(() => {
    const c = vales.find((v) => v.id === valeInicial)?.clienteId;
    return c && clientesIniciais.some((x) => x.id === c) ? c : "";
  });
  const [parcelas, setParcelas] = useState(1);
  const [extras, setExtras] = useState<ParteExtra[]>([]);
  const [valeId, setValeId] = useState<string | null>(valeInicial);
  const [clientes, setClientes] = useState(clientesIniciais);
  const [novaCliente, setNovaCliente] = useState(false);
  const [modoDesconto, setModoDesconto] = useState<"reais" | "percentual">("reais");
  const [descontoTexto, setDescontoTexto] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [recebidoTexto, setRecebidoTexto] = useState("");
  const [permitirNegativo, setPermitirNegativo] = useState(false);
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pecaAberta, setPecaAberta] = useState<PecaEstoque | null>(null);
  const [concluida, setConcluida] = useState<{ id: string; numero: number | null; texto: string; telefone: string | null } | null>(null);
  const [recuperada, setRecuperada] = useState(false);
  const [espera, setEspera] = useState<VendaEmEspera[]>([]);
  const [recentes, setRecentes] = useState<string[]>([]);
  // Uma chave por venda: se o envio repetir (clique duplo, rede lenta), o banco não grava duas vezes.
  const [chave, setChave] = useState(() => crypto.randomUUID());
  const carregou = useRef(false);

  const variantesPorId = useMemo(() => {
    const m = new Map<string, { p: PecaEstoque; v: VarianteEstoque }>();
    for (const p of pecas) for (const v of p.variantes) m.set(v.variante_id, { p, v });
    return m;
  }, [pecas]);

  /** Rascunho guardado volta só com peças que ainda existem, e com o saldo de agora. */
  const aplicarRascunho = useCallback(
    (r: Rascunho) => {
      const validos = r.itens.filter((i) => variantesPorId.has(i.variante_id)).map((i) => ({ ...i, saldo: variantesPorId.get(i.variante_id)!.v.saldo }));
      setItens(validos);
      setFormaId(formas.some((f) => f.id === r.formaId) ? r.formaId : (formaPadrao ?? ""));
      setCanalId(canais.some((c) => c.id === r.canalId) ? r.canalId : (canalPadrao ?? ""));
      setClienteId(clientesIniciais.some((c) => c.id === r.clienteId) ? r.clienteId : "");
      setModoDesconto(r.modoDesconto);
      setDescontoTexto(r.descontoTexto);
      setObservacoes(r.observacoes);
      setChave(r.chave || crypto.randomUUID());
      setParcelas(r.parcelas ?? 1);
      setExtras((r.extras ?? []).filter((e) => formas.some((f) => f.id === e.formaId)));
      setValeId(r.valeId && vales.some((v) => v.id === r.valeId) ? r.valeId : null);
      return validos.length;
    },
    [variantesPorId, formas, canais, clientesIniciais, formaPadrao, canalPadrao, vales],
  );

  // Ao abrir: recupera a venda em andamento (se a página recarregou), as vendas em espera e as recentes.
  useEffect(() => {
    if (carregou.current) return;
    carregou.current = true;
    const r = lerJson<Rascunho>(CHAVE_RASCUNHO);
    const esperaSalva = (lerJson<VendaEmEspera[]>(CHAVE_ESPERA) ?? []).filter((e) => agora() - e.salvoEm < VALIDADE_RASCUNHO_MS * 3);
    const recentesSalvos = lerJson<string[]>(CHAVE_RECENTES) ?? [];
    queueMicrotask(() => {
      setEspera(esperaSalva);
      setRecentes(recentesSalvos);
      if (r && r.itens?.length && agora() - r.salvoEm < VALIDADE_RASCUNHO_MS && aplicarRascunho(r) > 0) {
        setRecuperada(true);
        // A página pode ter recarregado depois de a venda ser gravada (resposta perdida): confere no banco.
        if (r.chave)
          consultarVenda(r.chave)
            .then((c) => {
              if (!c.ok || !c.dados) return;
              gravarJson(CHAVE_RASCUNHO, null);
              setItens([]);
              setRecuperada(false);
              setChave(crypto.randomUUID());
              notificar({ tipo: "sucesso", texto: `Essa venda já estava registrada${c.dados.numero ? ` (nº ${c.dados.numero})` : ""}. O carrinho foi limpo.` });
            })
            .catch(() => {});
      }
    });
  }, [aplicarRascunho, notificar]);

  // Guarda a venda em andamento a cada mudança
  useEffect(() => {
    if (!carregou.current) return;
    if (itens.length === 0) return gravarJson(CHAVE_RASCUNHO, null);
    gravarJson(CHAVE_RASCUNHO, { itens, formaId, canalId, clienteId, modoDesconto, descontoTexto, observacoes, chave, parcelas, extras, valeId, salvoEm: agora() } satisfies Rascunho);
  }, [itens, formaId, canalId, clienteId, modoDesconto, descontoTexto, observacoes, chave, parcelas, extras, valeId]);

  const forma = formas.find((f) => f.id === formaId) ?? null;
  const canal = canais.find((c) => c.id === canalId) ?? null;
  const cliente = clientes.find((c) => c.id === clienteId) ?? null;
  const noCarrinho = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of itens) m.set(i.variante_id, (m.get(i.variante_id) ?? 0) + i.quantidade);
    return m;
  }, [itens]);

  const subtotal = itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos, 0);
  const descontoItens = itens.reduce((t, i) => t + i.desconto_centavos, 0);
  const descontoPedido = (() => {
    if (descontoTexto.trim() === "") return 0;
    if (modoDesconto === "reais") return reaisParaCentavos(descontoTexto) ?? 0;
    const pct = percentualParaDecimal(descontoTexto);
    return pct === null ? 0 : descontoPercentual(subtotal - descontoItens, pct);
  })();
  const vale = vales.find((v) => v.id === valeId) ?? null;
  const plano = planejarPagamento({
    totalCentavos: Math.max(0, subtotal - descontoItens - descontoPedido),
    formas,
    principal: { formaId: formaId || null, parcelas: aceitaParcelas(forma?.nome) ? parcelas : 1 },
    extras: extras.map((e) => ({ formaId: e.formaId, valorCentavos: reaisParaCentavos(e.valorTexto) ?? 0, parcelas: aceitaParcelas(formas.find((f) => f.id === e.formaId)?.nome) ? e.parcelas : 1 })),
    vale: vale ? { id: vale.id, saldoCentavos: vale.saldoCentavos } : null,
  });
  const dividido = extras.length > 0 || plano.valeCentavos > 0;
  const resumo = resumirCarrinho(
    itens,
    { imposto, pagamento: plano.taxa, taxaFixaPagamentoCentavos: plano.taxaFixaCentavos, canal: canal?.taxa ?? 0, comissao: canal?.comissao ?? 0 },
    ctx,
    descontoPedido,
  );
  const semPreco = itens.filter((i) => i.preco_unitario_centavos === 0);
  const recebido = recebidoTexto.trim() ? reaisParaCentavos(recebidoTexto) : null;
  const troco = recebido !== null ? recebido - plano.restanteCentavos : null;

  const adicionar = useCallback(
    (p: PecaEstoque, v: VarianteEstoque, qtd = 1) => {
      setErro(null);
      setRecuperada(false);
      setItens((ls) => {
        const existe = ls.find((l) => l.variante_id === v.variante_id);
        if (existe) return ls.map((l) => (l.variante_id === v.variante_id ? { ...l, quantidade: l.quantidade + qtd } : l));
        const preco = p.precoCentavos ?? 0;
        return [
          ...ls,
          {
            produto_id: p.id,
            variante_id: v.variante_id,
            descricao: `${p.nome} · ${v.rotulo}`,
            quantidade: qtd,
            preco_unitario_centavos: preco,
            desconto_centavos: 0,
            custo_centavos: p.custoCentavos ?? 0,
            saldo: v.saldo,
            precoTexto: centavosParaTexto(preco),
            descontoTexto: "",
          },
        ];
      });
      // Retorno visual: o número no cartão da peça e a barra do carrinho (sem aviso que cubra a tela)
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(15);
    },
    [],
  );

  /** Toque na peça: com uma única opção disponível, adiciona direto; senão abre o seletor. */
  const tocarPeca = (p: PecaEstoque) => {
    const ativas = p.variantes.filter((v) => v.ativo);
    const livres = ativas.filter((v) => v.saldo - (noCarrinho.get(v.variante_id) ?? 0) > 0);
    if (ativas.length === 1 && livres.length === 1) return adicionar(p, livres[0]!);
    setPecaAberta(p);
  };
  const porCodigo = (codigo: string) => {
    const alvo = normalizarBusca(codigo);
    for (const p of pecas) {
      const v = p.variantes.find((x) => x.ativo && normalizarBusca(x.sku) === alvo);
      if (v) {
        adicionar(p, v);
        return true;
      }
    }
    return false;
  };

  const mudarQtd = (id: string, delta: number) =>
    setItens((ls) => ls.flatMap((l) => (l.variante_id !== id ? [l] : l.quantidade + delta <= 0 ? [] : [{ ...l, quantidade: l.quantidade + delta }])));
  const mudarTexto = (id: string, campo: "precoTexto" | "descontoTexto", texto: string) =>
    setItens((ls) =>
      ls.map((l) => {
        if (l.variante_id !== id) return l;
        const c = texto.trim() === "" ? 0 : reaisParaCentavos(texto);
        return campo === "precoTexto"
          ? { ...l, precoTexto: texto, preco_unitario_centavos: c !== null && c >= 0 ? c : l.preco_unitario_centavos }
          : { ...l, descontoTexto: texto, desconto_centavos: c !== null && c >= 0 ? c : l.desconto_centavos };
      }),
    );
  const limpar = () => {
    setItens([]);
    setDescontoTexto("");
    setObservacoes("");
    setClienteId("");
    setRecebidoTexto("");
    setPermitirNegativo(false);
    setErro(null);
    setRecuperada(false);
    setChave(crypto.randomUUID());
    setParcelas(1);
    setExtras([]);
    setValeId(null);
    gravarJson(CHAVE_RASCUNHO, null);
  };

  const guardarEmEspera = () => {
    if (itens.length === 0) return;
    const rotulo = `${cliente?.nome ?? "Sem cliente"} · ${resumo.pecas} peça${resumo.pecas === 1 ? "" : "s"} · ${formatarMoeda(resumo.total)}`;
    const nova: VendaEmEspera = { id: crypto.randomUUID(), rotulo, salvoEm: agora(), rascunho: { itens, formaId, canalId, clienteId, modoDesconto, descontoTexto, observacoes, chave, parcelas, extras, valeId, salvoEm: agora() } };
    const lista = [nova, ...espera].slice(0, 10);
    setEspera(lista);
    gravarJson(CHAVE_ESPERA, lista);
    limpar();
    setCarrinhoAberto(false);
    notificar({ tipo: "sucesso", texto: "Venda guardada. Retome quando a cliente voltar." });
  };
  const retomar = (e: VendaEmEspera) => {
    if (itens.length > 0 && !window.confirm("Há uma venda em andamento. Trocar por esta? (A atual será descartada.)")) return;
    const n = aplicarRascunho(e.rascunho);
    const lista = espera.filter((x) => x.id !== e.id);
    setEspera(lista);
    gravarJson(CHAVE_ESPERA, lista);
    notificar({ tipo: n ? "sucesso" : "erro", texto: n ? "Venda retomada." : "As peças dessa venda não estão mais disponíveis." });
  };
  const descartarEspera = (e: VendaEmEspera) => {
    const lista = espera.filter((x) => x.id !== e.id);
    setEspera(lista);
    gravarJson(CHAVE_ESPERA, lista);
  };

  const comprovante = (numero: number | null) => {
    const linhas = [
      "*Dany Gontijo Concept*",
      `Comprovante de compra${numero ? ` nº ${numero}` : ""} (não é documento fiscal)`,
      new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
      "",
      ...itens.map((i) => `${i.quantidade}x ${i.descricao}: ${formatarMoeda(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos)}`),
      ...(descontoPedido > 0 ? [`Desconto: −${formatarMoeda(descontoPedido)}`] : []),
      `*Total: ${formatarMoeda(resumo.total)}*`,
      ...plano.pagamentos.map((p) => {
        const nome = "devolucao_id" in p ? "Vale-troca" : (formas.find((f) => f.id === p.forma_pagamento_id)?.nome ?? "Pagamento");
        return `${nome}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}: ${formatarMoeda(p.valor_centavos)}`;
      }),
      ...(troco !== null && troco > 0 ? [`Troco: ${formatarMoeda(troco)}`] : []),
      "",
      "Obrigada pela preferência! 🤍",
    ];
    return linhas.join("\n");
  };

  const confirmar = () => {
    setErro(null);
    if (itens.length === 0) return setErro("O carrinho está vazio.");
    if (plano.erro) return setErro(plano.erro);
    if (itens.some((i) => i.desconto_centavos > i.quantidade * i.preco_unitario_centavos)) return setErro("Algum desconto de peça é maior que o valor dela.");
    if (descontoPedido > subtotal - descontoItens) return setErro("O desconto da venda é maior que o total.");
    if (resumo.semEstoque.length > 0 && !permitirNegativo) {
      setMaisOpcoes(true);
      return setErro("Há peças sem estoque suficiente no sistema. Confira ou marque “vender mesmo assim”.");
    }
    iniciar(async () => {
      const dadosVenda = {
        chave,
        forma_pagamento_id: formaId || null,
        pagamentos: plano.pagamentos,
        canal_id: canalId || null,
        cliente_id: clienteId || null,
        desconto_pedido_centavos: descontoPedido,
        permitir_estoque_negativo: permitirNegativo,
        observacoes,
        itens: itens.map((i) => ({ variante_id: i.variante_id, quantidade: i.quantidade, preco_unitario_centavos: i.preco_unitario_centavos, desconto_centavos: i.desconto_centavos })),
      };
      let r: Awaited<ReturnType<typeof confirmarVenda>>;
      try {
        r = await confirmarVenda(dadosVenda);
      } catch {
        // A resposta se perdeu (internet caiu, servidor reiniciou). Antes de deixar tentar de novo,
        // pergunta ao banco se a venda desta chave já foi gravada.
        const c = await consultarVenda(chave).catch(() => null);
        if (c?.ok && c.dados) r = { ok: true, dados: c.dados };
        else {
          const texto = c?.ok
            ? "A conexão caiu e a venda não foi gravada. Pode tentar de novo."
            : "Sem conexão. Não deu para saber se a venda foi gravada: tente de novo quando a internet voltar (o sistema não duplica).";
          setErro(texto);
          notificar({ tipo: "erro", texto });
          return;
        }
      }
      if (!r.ok) {
        setErro(r.erro);
        notificar({ tipo: "erro", texto: r.erro });
        return;
      }
      const numero = r.dados?.numero ?? null;
      setConcluida({ id: r.dados?.id ?? "", numero, texto: comprovante(numero), telefone: cliente?.telefone ?? null });
      const novosRecentes = [...new Set([...itens.map((i) => i.produto_id), ...recentes])].slice(0, 12);
      setRecentes(novosRecentes);
      gravarJson(CHAVE_RECENTES, novosRecentes);
      limpar();
      setCarrinhoAberto(false);
      router.refresh();
    });
  };

  const carrinho = (
    <div className="space-y-5">
      {recuperada && (
        <Aviso tipo="info" titulo="Venda recuperada">
          A página recarregou e a venda em andamento foi mantida.{" "}
          <button type="button" className="font-semibold underline" onClick={limpar}>
            Descartar
          </button>
        </Aviso>
      )}
      {itens.length === 0 ? (
        <p className="rounded-xl border border-dashed border-linha p-6 text-center text-sm text-texto-suave">Toque numa peça para adicionar.</p>
      ) : (
        <ul className="space-y-2">
          {itens.map((i) => {
            const falta = i.quantidade > i.saldo;
            return (
              <li key={i.variante_id} className={`rounded-xl border p-3 ${falta ? "border-status-abaixo/60 bg-status-abaixo/5" : "border-linha bg-papel"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug">{i.descricao}</p>
                    {falta && <p className="text-xs font-semibold text-status-abaixo">Só {i.saldo} no estoque do sistema</p>}
                  </div>
                  <button type="button" className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-suave hover:text-status-prejuizo" aria-label={`Remover ${i.descricao}`} onClick={() => mudarQtd(i.variante_id, -i.quantidade)}>
                    <Trash2 size={17} aria-hidden />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex h-11 items-center rounded-lg border border-linha">
                    <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label="Diminuir" onClick={() => mudarQtd(i.variante_id, -1)}>
                      <Minus size={16} aria-hidden />
                    </button>
                    <span className="numeros w-7 text-center font-semibold">{i.quantidade}</span>
                    <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label="Aumentar" onClick={() => mudarQtd(i.variante_id, 1)}>
                      <Plus size={16} aria-hidden />
                    </button>
                  </div>
                  <p className="numeros font-serif text-xl font-semibold">{formatarMoeda(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos)}</p>
                </div>
                <details className="mt-1 text-xs">
                  <summary className="cursor-pointer py-1.5 font-semibold text-texto-suave">Mudar preço ou dar desconto nesta peça</summary>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <CampoMoeda rotulo="Preço de cada" valor={i.precoTexto} aoMudar={(t) => mudarTexto(i.variante_id, "precoTexto", t)} />
                    <CampoMoeda rotulo="Desconto (R$)" valor={i.descontoTexto} aoMudar={(t) => mudarTexto(i.variante_id, "descontoTexto", t)} placeholder="0,00" />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      {itens.length > 0 && (
        <>
          <section aria-labelledby="titulo-pagamento">
            <h3 id="titulo-pagamento" className="mb-2 text-sm font-semibold">
              Como a cliente vai pagar?
            </h3>
            {formas.length === 0 ? (
              <Aviso tipo="alerta">
                Nenhuma forma de pagamento cadastrada.{" "}
                <Link href="/taxas" className="font-semibold underline">
                  Cadastrar Pix, cartões e dinheiro
                </Link>
              </Aviso>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {formas.map((f) => {
                  const Icone = iconeForma(f.nome);
                  const sel = formaId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={sel}
                      onClick={() => setFormaId(f.id)}
                      className={`flex min-h-14 items-center gap-2.5 rounded-xl border-2 px-3 text-left text-sm font-semibold transition-colors duration-150 ${sel ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel hover:border-caramelo"}`}
                    >
                      <Icone size={20} aria-hidden className="shrink-0" />
                      <span className="min-w-0 leading-tight">
                        {f.nome}
                        {(f.taxa > 0 || f.taxaFixaCentavos > 0) && (
                          <span className={`block text-[0.7rem] font-normal ${sel ? "text-creme/80" : "text-texto-suave"}`}>
                            taxa {formatarPercentual(f.taxa)}
                            {f.taxaFixaCentavos ? ` + ${formatarMoeda(f.taxaFixaCentavos)}` : ""}
                          </span>
                        )}
                      </span>
                      {sel && <Check size={16} className="ml-auto shrink-0" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            )}
            {aceitaParcelas(forma?.nome) && plano.restanteCentavos > 0 && (
              <label className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold">
                Parcelas
                <select className={`${CLASSE_ENTRADA} h-11 w-auto!`} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, k) => k + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "À vista (1x)" : `${n}x de ${formatarMoeda(Math.round(plano.restanteCentavos / n))}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {ehDinheiro(forma?.nome) && plano.restanteCentavos > 0 && (
              <div className="mt-3 grid grid-cols-2 items-end gap-3">
                <CampoMoeda rotulo="Valor recebido em dinheiro" valor={recebidoTexto} aoMudar={setRecebidoTexto} placeholder={centavosParaTexto(plano.restanteCentavos)} />
                <p className="pb-2 text-sm">
                  {troco === null ? <span className="text-texto-suave">Troco aparece aqui</span> : troco < 0 ? <span className="font-semibold text-status-prejuizo">Faltam {formatarMoeda(-troco)}</span> : <>Troco: <strong className="numeros text-lg">{formatarMoeda(troco)}</strong></>}
                </p>
              </div>
            )}

            {(extras.length > 0 || vales.length > 0) && (
              <div className="mt-3 space-y-2 rounded-xl border border-linha bg-papel p-3">
                {vales.length > 0 && (
                  <label className="block text-xs font-semibold">
                    Vale-troca
                    <select className={`${CLASSE_ENTRADA} mt-1 h-11`} value={valeId ?? ""} onChange={(e) => setValeId(e.target.value || null)}>
                      <option value="">Não usar</option>
                      {vales.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.rotulo} · saldo {formatarMoeda(v.saldoCentavos)}
                        </option>
                      ))}
                    </select>
                    {plano.valeCentavos > 0 && <span className="mt-1 block font-normal text-texto-suave">Abate {formatarMoeda(plano.valeCentavos)} desta compra.</span>}
                  </label>
                )}
                {extras.map((e, k) => {
                  const f = formas.find((x) => x.id === e.formaId);
                  return (
                    <div key={e.chave} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-end gap-2">
                      <label className="text-xs font-semibold">
                        {k === 0 ? "Parte paga em" : "Mais uma parte em"}
                        <select className={`${CLASSE_ENTRADA} mt-1 h-11`} value={e.formaId} onChange={(ev) => setExtras((l) => l.map((x) => (x.chave === e.chave ? { ...x, formaId: ev.target.value } : x)))}>
                          <option value="">Escolha</option>
                          {formas.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                      <CampoMoeda rotulo="Valor" valor={e.valorTexto} aoMudar={(t) => setExtras((l) => l.map((x) => (x.chave === e.chave ? { ...x, valorTexto: t } : x)))} placeholder="0,00" />
                      <button type="button" className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:text-status-prejuizo" aria-label="Tirar esta parte" onClick={() => setExtras((l) => l.filter((x) => x.chave !== e.chave))}>
                        <X size={16} aria-hidden />
                      </button>
                      {aceitaParcelas(f?.nome) && (
                        <select className={`${CLASSE_ENTRADA} col-span-3 h-11`} value={e.parcelas} onChange={(ev) => setExtras((l) => l.map((x) => (x.chave === e.chave ? { ...x, parcelas: Number(ev.target.value) } : x)))} aria-label="Parcelas desta parte">
                          {Array.from({ length: 12 }, (_, n) => n + 1).map((n) => (
                            <option key={n} value={n}>
                              {n === 1 ? "À vista (1x)" : `Em ${n}x`}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {dividido && (
              <p className={`mt-2 text-sm ${plano.erro ? "font-semibold text-status-prejuizo" : "text-texto-suave"}`}>
                {plano.erro ??
                  (plano.restanteCentavos > 0 ? (
                    <>
                      O restante, <strong className="numeros text-texto">{formatarMoeda(plano.restanteCentavos)}</strong>, fica em {forma?.nome ?? "…"}.
                    </>
                  ) : (
                    "As partes já cobrem o total."
                  ))}
              </p>
            )}
            {formas.length > 1 && extras.length < 3 && (
              <button
                type="button"
                className="mt-2 min-h-11 text-sm font-semibold text-caramelo underline-offset-2 hover:underline"
                onClick={() => setExtras((l) => [...l, { chave: crypto.randomUUID(), formaId: formas.find((f) => f.id !== formaId)?.id ?? "", valorTexto: "", parcelas: 1 }])}
              >
                + Dividir o pagamento em outra forma
              </button>
            )}
          </section>

          <section>
            <span className="mb-1.5 block text-sm font-semibold">Cliente (opcional)</span>
            <div className="flex gap-2">
              <select className={`${CLASSE_ENTRADA} h-11`} value={clienteId} onChange={(e) => setClienteId(e.target.value)} aria-label="Cliente">
                <option value="">Sem identificar</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <Botao variante="secundario" className="h-11 shrink-0" onClick={() => setNovaCliente(true)}>
                <UserPlus size={17} aria-hidden /> Nova
              </Botao>
            </div>
          </section>

          <details open={maisOpcoes} onToggle={(e) => setMaisOpcoes(e.currentTarget.open)} className="rounded-xl border border-linha bg-papel">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between px-4 text-sm font-semibold">
              Desconto, canal, observações e lucro
              <ChevronDown size={16} aria-hidden />
            </summary>
            <div className="space-y-4 border-t border-linha p-4">
              <div>
                <span className="mb-1 block text-xs font-semibold">Desconto na venda toda</span>
                <div className="flex gap-2">
                  <div className="flex shrink-0 rounded-lg border border-linha p-0.5" role="group" aria-label="Tipo de desconto">
                    {(["reais", "percentual"] as const).map((m) => (
                      <button key={m} type="button" aria-pressed={modoDesconto === m} onClick={() => setModoDesconto(m)} className={`min-w-11 rounded-md px-2.5 text-sm font-semibold ${modoDesconto === m ? "bg-marrom text-creme" : "text-texto-suave"}`}>
                        {m === "reais" ? "R$" : "%"}
                      </button>
                    ))}
                  </div>
                  <input className={`${CLASSE_ENTRADA} h-11 text-right`} inputMode="decimal" placeholder={modoDesconto === "reais" ? "0,00" : "0"} value={descontoTexto} onChange={(e) => setDescontoTexto(e.target.value)} aria-label="Valor do desconto na venda" />
                </div>
              </div>
              <label className="block text-xs font-semibold">
                Onde vendeu
                <select className={`${CLASSE_ENTRADA} mt-1 h-11`} value={canalId} onChange={(e) => setCanalId(e.target.value)}>
                  <option value="">Não informar</option>
                  {canais.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold">
                Observações
                <input className={`${CLASSE_ENTRADA} mt-1 h-11`} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: troca em 7 dias, embrulho para presente" />
              </label>
              {resumo.semEstoque.length > 0 && <CaixaMarcacao rotulo="Vender mesmo assim (o estoque fica negativo até a próxima entrada ou contagem)" checked={permitirNegativo} onChange={(e) => setPermitirNegativo(e.target.checked)} />}
              {resumo.total > 0 && (
                <div className="space-y-1 rounded-lg bg-creme/70 p-3 text-xs text-texto-suave">
                  <p className="mb-1 font-semibold text-texto">Quanto sobra desta venda (estimativa)</p>
                  <Linha rotulo="Custo das peças" valor={formatarMoeda(resumo.pedido.centavos.cmv)} />
                  <Linha rotulo={`Taxas e impostos (${formatarPercentual(resumo.dv)}${plano.taxaFixaCentavos ? " + fixa" : ""})`} valor={formatarMoeda(resumo.pedido.centavos.variaveis)} />
                  <Linha rotulo={`Sobra da venda · margem de contribuição (${formatarPercentual(resumo.margemContribuicao)})`} valor={formatarMoeda(resumo.pedido.centavos.margemContribuicao)} forte />
                  <Linha rotulo="Parte das despesas da loja" valor={formatarMoeda(resumo.pedido.centavos.rateioFixo)} />
                  <Linha rotulo={`Lucro estimado (${formatarPercentual(resumo.margemResultado)})`} valor={formatarMoeda(resumo.pedido.centavos.resultadoEstimado)} forte alerta={resumo.pedido.centavos.resultadoEstimado < 0} />
                </div>
              )}
            </div>
          </details>

          <div className="space-y-1 text-sm">
            <Linha rotulo={`Subtotal (${resumo.pecas} peça${resumo.pecas === 1 ? "" : "s"})`} valor={formatarMoeda(resumo.subtotal)} />
            {resumo.descontos > 0 && <Linha rotulo="Descontos" valor={`− ${formatarMoeda(resumo.descontos)}`} />}
          </div>

          {semPreco.length > 0 && (
            <Aviso tipo="alerta" titulo="Peça com preço zero">
              {semPreco.map((i) => i.descricao).join(", ")}. Confira antes de confirmar.
            </Aviso>
          )}
          {resumo.pedido.centavos.resultadoEstimado < 0 && resumo.total > 0 && (
            <Aviso tipo="alerta" titulo="Venda com prejuízo estimado">
              Com esses descontos e taxas, a venda não cobre o custo e a parte das despesas da loja.
            </Aviso>
          )}
          {erro && (
            <p className="text-sm font-semibold text-erro" role="alert">
              {erro}
            </p>
          )}
          <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-linha bg-papel px-5 pb-1 pt-3 lg:static lg:mx-0 lg:border-0 lg:p-0">
            <Botao className="h-14 w-full text-base" onClick={confirmar} carregando={pendente}>
              Confirmar venda · {formatarMoeda(resumo.total)}
            </Botao>
            <div className="flex gap-2">
              <Botao variante="fantasma" className="h-11 flex-1" onClick={guardarEmEspera} disabled={pendente}>
                <PauseCircle size={16} aria-hidden /> Guardar para depois
              </Botao>
              <Botao variante="fantasma" className="h-11" onClick={() => window.confirm("Esvaziar o carrinho?") && limpar()} disabled={pendente}>
                <Trash2 size={16} aria-hidden /> Limpar
              </Botao>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {espera.length > 0 && (
        <div className="mb-4 rounded-xl border border-caramelo/50 bg-papel p-3">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <PauseCircle size={16} aria-hidden /> Vendas guardadas
          </p>
          <ul className="space-y-1.5">
            {espera.map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-sm">
                <button type="button" onClick={() => retomar(e)} className="min-h-11 flex-1 rounded-lg bg-creme px-3 text-left font-semibold">
                  {e.rotulo}
                </button>
                <button type="button" onClick={() => descartarEspera(e)} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:text-status-prejuizo" aria-label={`Descartar ${e.rotulo}`}>
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <Catalogo pecas={pecas} noCarrinho={noCarrinho} recentes={recentes} aoTocar={tocarPeca} aoCodigo={porCodigo} />
        <Cartao className="hidden self-start p-5 lg:sticky lg:top-6 lg:block">
          <h2 className="mb-4 font-serif text-2xl font-semibold text-marrom">Carrinho</h2>
          {carrinho}
        </Cartao>
      </div>

      {/* Celular e tablet: barra fixa acima da navegação, com peças, total e "Ver carrinho" */}
      {itens.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:hidden">
          <button type="button" onClick={() => setCarrinhoAberto(true)} className="animar-folha mx-auto flex min-h-14 w-full max-w-lg items-center justify-between gap-3 rounded-2xl bg-marrom px-4 text-creme shadow-lg">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className="numeros flex size-7 items-center justify-center rounded-full bg-creme text-xs text-marrom">{resumo.pecas}</span>
              Ver carrinho
            </span>
            <span className="numeros font-serif text-2xl">{formatarMoeda(resumo.total)}</span>
          </button>
        </div>
      )}
      <Dialogo aberto={carrinhoAberto} aoFechar={() => setCarrinhoAberto(false)} titulo="Carrinho" largura="sm:max-w-xl">
        {carrinho}
      </Dialogo>

      <SeletorVariante
        key={pecaAberta?.id ?? "nenhuma"}
        peca={pecaAberta}
        noCarrinho={noCarrinho}
        aoFechar={() => setPecaAberta(null)}
        aoEscolher={(p, v, qtd) => {
          adicionar(p, v, qtd);
          setPecaAberta(null);
        }}
      />

      <Dialogo aberto={!!concluida} aoFechar={() => setConcluida(null)} titulo="Venda registrada" largura="sm:max-w-md">
        {concluida && <VendaConcluida venda={concluida} aoNova={() => setConcluida(null)} />}
      </Dialogo>

      <Dialogo aberto={novaCliente} aoFechar={() => setNovaCliente(false)} titulo="Nova cliente" largura="sm:max-w-2xl">
        {novaCliente && (
          <FormCliente
            cliente={null}
            aoTerminar={() => setNovaCliente(false)}
            aoSalvar={(c) => {
              setClientes((l) => [...l, { id: c.id, nome: c.nome, telefone: null }].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));
              setClienteId(c.id);
            }}
          />
        )}
      </Dialogo>
    </>
  );
}

function VendaConcluida({ venda, aoNova }: { venda: { id: string; numero: number | null; texto: string; telefone: string | null }; aoNova: () => void }) {
  const link = linkWhatsApp(venda.telefone, venda.texto) ?? linkWhatsAppSemNumero(venda.texto);
  return (
    <div className="space-y-4 text-center">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-status-dentro/15 text-status-dentro">
        <Check size={34} strokeWidth={2.4} aria-hidden />
      </div>
      <p className="text-sm text-texto-suave">
        {venda.numero ? <>Venda nº <strong className="text-texto">{venda.numero}</strong> salva. </> : "Venda salva. "}O estoque já foi atualizado.
      </p>
      <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-creme p-3 text-left font-sans text-xs">{venda.texto}</pre>
      <a href={link} target="_blank" rel="noopener noreferrer" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#1f7a4d] px-4 font-semibold text-white">
        <MessageCircle size={18} aria-hidden /> {venda.telefone && linkWhatsApp(venda.telefone) ? "Enviar comprovante no WhatsApp da cliente" : "Enviar comprovante no WhatsApp"}
      </a>
      <p className="text-xs text-texto-suave">Comprovante interno, não é nota fiscal. O WhatsApp abre com a mensagem pronta; nada é enviado sem você tocar em enviar.</p>
      <div className="flex gap-2">
        {venda.id && (
          <Link href={`/pdv/pedidos/${venda.id}`} className="flex min-h-12 flex-1 items-center justify-center rounded-lg border border-linha font-semibold">
            Ver pedido
          </Link>
        )}
        <Botao className="h-12 flex-1" onClick={aoNova}>
          <PackagePlus size={17} aria-hidden /> Nova venda
        </Botao>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor, forte, alerta }: { rotulo: ReactNode; valor: string; forte?: boolean; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span>{rotulo}</span>
      <span className={`numeros shrink-0 ${forte ? "font-semibold text-texto" : ""} ${alerta ? "text-status-prejuizo" : ""}`}>{valor}</span>
    </div>
  );
}
