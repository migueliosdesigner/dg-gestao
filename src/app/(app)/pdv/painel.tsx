"use client";

import { Minus, PackagePlus, Plus, Search, ShoppingBag, Trash2, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { FormCliente } from "@/app/(app)/clientes/painel";
import { Miniatura } from "@/components/produtos/miniatura";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CaixaMarcacao, CampoMoeda, CLASSE_ENTRADA, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { Selo } from "@/components/ui/selo";
import type { PecaEstoque, VarianteEstoque } from "@/lib/estoque/painel";
import { montarContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import { descontoPercentual, resumirCarrinho, type ItemCarrinho } from "@/lib/pdv/carrinho";
import { confirmarVenda } from "./acoes";

export interface DadosPdv {
  entradas: ContextoLojaEntrada;
  imposto: number;
  formas: { id: string; nome: string; taxa: number; taxaFixaCentavos: number }[];
  canais: { id: string; nome: string; taxa: number; comissao: number }[];
  formaPadrao: string | null;
  canalPadrao: string | null;
  pecas: PecaEstoque[];
  clientes: { id: string; nome: string; telefone: string | null }[];
}

interface LinhaCarrinho extends ItemCarrinho {
  /** Texto do preço e do desconto como digitado (em reais). */
  precoTexto: string;
  descontoTexto: string;
}

const LIMITE_LISTA = 40;

// ---------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------
function Catalogo({ pecas, noCarrinho, aoAdicionar }: { pecas: PecaEstoque[]; noCarrinho: Map<string, number>; aoAdicionar: (p: PecaEstoque, v: VarianteEstoque) => void }) {
  const [busca, setBusca] = useState("");
  const termo = busca.trim().toLowerCase();
  const filtradas = termo
    ? pecas.filter((p) => p.nome.toLowerCase().includes(termo) || p.sku.toLowerCase().includes(termo) || p.variantes.some((v) => v.sku.toLowerCase() === termo || v.rotulo.toLowerCase().includes(termo)))
    : pecas;
  return (
    <Cartao className="min-w-0">
      <div className="border-b border-linha p-4">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
          <input
            className={`${CLASSE_ENTRADA} pl-9`}
            placeholder="Buscar peça por nome, SKU, cor ou tamanho…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar peça para vender"
            onKeyDown={(e) => {
              // Leitor de código de barras: SKU exato + Enter adiciona direto
              if (e.key !== "Enter") return;
              for (const p of pecas) {
                const v = p.variantes.find((x) => x.sku.toLowerCase() === termo);
                if (v) {
                  aoAdicionar(p, v);
                  setBusca("");
                  return;
                }
              }
            }}
          />
        </div>
        <p className="mt-1.5 text-xs text-texto-suave">Digite o SKU exato da variante e aperte Enter para adicionar direto (funciona com leitor de código de barras).</p>
      </div>
      {pecas.length === 0 ? (
        <div className="p-4">
          <EstadoVazio icone={ShoppingBag} titulo="Nenhuma peça para vender" texto="Cadastre peças com cores e tamanhos em Produtos e registre a entrada no Estoque." />
        </div>
      ) : filtradas.length === 0 ? (
        <p className="p-6 text-center text-sm text-texto-suave">Nenhuma peça encontrada.</p>
      ) : (
        <ul className="divide-y divide-linha">
          {filtradas.slice(0, LIMITE_LISTA).map((p) => (
            <li key={p.id} className="flex gap-3 p-4">
              <Miniatura src={p.foto} nome={p.nome} tamanho={44} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-semibold">{p.nome}</p>
                  <p className="numeros font-serif text-lg text-marrom">{p.precoCentavos === null ? <span className="text-sm text-status-abaixo">Sem preço</span> : formatarMoeda(p.precoCentavos)}</p>
                </div>
                <p className="text-xs text-texto-suave">{p.sku}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.variantes.map((v) => {
                    const qtd = noCarrinho.get(v.variante_id) ?? 0;
                    const disponivel = v.saldo - qtd;
                    return (
                      <button
                        key={v.variante_id}
                        type="button"
                        onClick={() => aoAdicionar(p, v)}
                        title={`Saldo ${v.saldo}${qtd ? `, ${qtd} no carrinho` : ""}`}
                        aria-label={`Adicionar ${v.rotulo} (disponível ${disponivel})`}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors hover:border-caramelo ${
                          qtd ? "border-marrom bg-marrom text-creme" : disponivel <= 0 ? "border-dashed border-linha text-texto-suave/70" : "border-linha bg-papel text-texto"
                        }`}
                      >
                        {v.rotulo}
                        <span className={`numeros rounded-full px-1.5 text-[0.65rem] ${qtd ? "bg-creme/20" : disponivel <= 0 ? "bg-status-prejuizo/10 text-status-prejuizo" : "bg-creme"}`}>
                          {disponivel <= 0 && !qtd ? "sem estoque" : disponivel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {p.variantes.every((v) => v.saldo <= 0) && (
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-texto-suave">
                    Nenhuma unidade registrada no estoque. A peça foi cadastrada, mas falta dar entrada das quantidades.
                    <Link href={`/estoque?entrada=1&peca=${p.id}`} className="inline-flex items-center gap-1 font-semibold text-marrom underline">
                      <PackagePlus size={13} aria-hidden /> Dar entrada
                    </Link>
                  </p>
                )}
              </div>
            </li>
          ))}
          {filtradas.length > LIMITE_LISTA && <li className="p-3 text-center text-xs text-texto-suave">Mostrando {LIMITE_LISTA} de {filtradas.length}. Refine a busca.</li>}
        </ul>
      )}
    </Cartao>
  );
}

// ---------------------------------------------------------------
// Painel
// ---------------------------------------------------------------
export function PainelPdv({ entradas, imposto, formas, canais, formaPadrao, canalPadrao, pecas, clientes: clientesIniciais }: DadosPdv) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const [itens, setItens] = useState<LinhaCarrinho[]>([]);
  const [formaId, setFormaId] = useState(formaPadrao ?? "");
  const [canalId, setCanalId] = useState(canalPadrao ?? "");
  const [clienteId, setClienteId] = useState("");
  const [clientes, setClientes] = useState(clientesIniciais);
  const [novaCliente, setNovaCliente] = useState(false);
  const [modoDesconto, setModoDesconto] = useState<"reais" | "percentual">("reais");
  const [descontoTexto, setDescontoTexto] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [permitirNegativo, setPermitirNegativo] = useState(false);
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Uma chave por venda: se o envio repetir (clique duplo, rede lenta), o banco não grava duas vezes.
  const [chave, setChave] = useState(() => crypto.randomUUID());

  const forma = formas.find((f) => f.id === formaId) ?? null;
  const canal = canais.find((c) => c.id === canalId) ?? null;
  const noCarrinho = useMemo(() => new Map(itens.map((i) => [i.variante_id, i.quantidade])), [itens]);

  const subtotal = itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos, 0);
  const descontoItens = itens.reduce((t, i) => t + i.desconto_centavos, 0);
  const descontoPedido = (() => {
    if (descontoTexto.trim() === "") return 0;
    if (modoDesconto === "reais") return reaisParaCentavos(descontoTexto) ?? 0;
    const pct = percentualParaDecimal(descontoTexto);
    return pct === null ? 0 : descontoPercentual(subtotal - descontoItens, pct);
  })();
  const resumo = resumirCarrinho(
    itens,
    { imposto, pagamento: forma?.taxa ?? 0, taxaFixaPagamentoCentavos: forma?.taxaFixaCentavos ?? 0, canal: canal?.taxa ?? 0, comissao: canal?.comissao ?? 0 },
    ctx,
    descontoPedido,
  );
  const semPreco = itens.filter((i) => i.preco_unitario_centavos === 0);

  const adicionar = useCallback((p: PecaEstoque, v: VarianteEstoque) => {
    setErro(null);
    setItens((ls) => {
      const existe = ls.find((l) => l.variante_id === v.variante_id);
      if (existe) return ls.map((l) => (l.variante_id === v.variante_id ? { ...l, quantidade: l.quantidade + 1 } : l));
      const preco = p.precoCentavos ?? 0;
      return [
        ...ls,
        {
          variante_id: v.variante_id,
          descricao: `${p.nome} · ${v.rotulo}`,
          quantidade: 1,
          preco_unitario_centavos: preco,
          desconto_centavos: 0,
          custo_centavos: p.custoCentavos ?? 0,
          saldo: v.saldo,
          precoTexto: centavosParaTexto(preco),
          descontoTexto: "",
        },
      ];
    });
  }, []);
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
    setPermitirNegativo(false);
    setErro(null);
  };

  const confirmar = () => {
    setErro(null);
    if (!formaId) return setErro("Escolha a forma de pagamento.");
    if (itens.some((i) => i.desconto_centavos > i.quantidade * i.preco_unitario_centavos)) return setErro("Algum desconto de peça é maior que o valor dela.");
    if (descontoPedido > subtotal - descontoItens) return setErro("O desconto do pedido é maior que o total.");
    if (resumo.semEstoque.length > 0 && !permitirNegativo) return setErro("Há peças sem saldo suficiente. Confira ou marque “vender mesmo assim”.");
    iniciar(async () => {
      const r = await confirmarVenda({
        chave,
        forma_pagamento_id: formaId,
        canal_id: canalId || null,
        cliente_id: clienteId || null,
        desconto_pedido_centavos: descontoPedido,
        permitir_estoque_negativo: permitirNegativo,
        observacoes,
        itens: itens.map((i) => ({ variante_id: i.variante_id, quantidade: i.quantidade, preco_unitario_centavos: i.preco_unitario_centavos, desconto_centavos: i.desconto_centavos })),
      });
      if (!r.ok) {
        setErro(r.erro);
        notificar({ tipo: "erro", texto: r.erro });
        return;
      }
      notificar({ tipo: "sucesso", texto: r.mensagem ?? "Venda registrada.", link: r.dados ? { href: `/pdv/pedidos/${r.dados.id}`, rotulo: "Ver pedido" } : undefined });
      limpar();
      setChave(crypto.randomUUID());
      setCarrinhoAberto(false);
      router.refresh();
    });
  };

  const carrinho = (
    <div className="space-y-4">
      {itens.length === 0 ? (
        <p className="rounded-xl border border-dashed border-linha p-6 text-center text-sm text-texto-suave">Toque numa cor/tamanho para adicionar ao carrinho.</p>
      ) : (
        <ul className="space-y-2">
          {itens.map((i) => {
            const falta = i.quantidade > i.saldo;
            return (
              <li key={i.variante_id} className={`rounded-xl border p-3 ${falta ? "border-status-abaixo/60 bg-status-abaixo/5" : "border-linha"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-snug">{i.descricao}</p>
                  <button type="button" className="rounded p-1 text-texto-suave hover:text-status-prejuizo" aria-label={`Remover ${i.descricao}`} onClick={() => mudarQtd(i.variante_id, -i.quantidade)}>
                    <X size={15} aria-hidden />
                  </button>
                </div>
                {falta && <p className="text-xs text-status-abaixo">Saldo no sistema: {i.saldo}</p>}
                <div className="mt-2 grid grid-cols-[auto_1fr_1fr] items-end gap-2">
                  <div>
                    <span className="mb-1 block text-xs font-semibold">Qtd.</span>
                    <div className="flex h-[38px] items-center rounded-lg border border-linha">
                      <button type="button" className="px-2 text-texto-suave hover:text-texto" aria-label="Diminuir" onClick={() => mudarQtd(i.variante_id, -1)}>
                        <Minus size={14} aria-hidden />
                      </button>
                      <span className="numeros w-6 text-center text-sm font-semibold">{i.quantidade}</span>
                      <button type="button" className="px-2 text-texto-suave hover:text-texto" aria-label="Aumentar" onClick={() => mudarQtd(i.variante_id, 1)}>
                        <Plus size={14} aria-hidden />
                      </button>
                    </div>
                  </div>
                  <CampoMoeda rotulo="Preço unit." valor={i.precoTexto} aoMudar={(t) => mudarTexto(i.variante_id, "precoTexto", t)} />
                  <CampoMoeda rotulo="Desconto" valor={i.descontoTexto} aoMudar={(t) => mudarTexto(i.variante_id, "descontoTexto", t)} placeholder="0,00" />
                </div>
                <p className="numeros mt-1.5 text-right text-xs text-texto-suave">
                  Total da linha <span className="font-semibold text-texto">{formatarMoeda(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos)}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold">
          Forma de pagamento <span className="text-erro">*</span>
          <select className={`${CLASSE_ENTRADA} mt-1`} value={formaId} onChange={(e) => setFormaId(e.target.value)}>
            <option value="">Escolha…</option>
            {formas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome} ({formatarPercentual(f.taxa)}
                {f.taxaFixaCentavos ? ` + ${formatarMoeda(f.taxaFixaCentavos)}` : ""})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold">
          Canal
          <select className={`${CLASSE_ENTRADA} mt-1`} value={canalId} onChange={(e) => setCanalId(e.target.value)}>
            <option value="">Sem canal</option>
            {canais.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold">Cliente</span>
          <div className="flex gap-2">
            <select className={CLASSE_ENTRADA} value={clienteId} onChange={(e) => setClienteId(e.target.value)} aria-label="Cliente">
              <option value="">Sem identificar</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                  {c.telefone ? ` · ${c.telefone}` : ""}
                </option>
              ))}
            </select>
            <Botao variante="secundario" onClick={() => setNovaCliente(true)} aria-label="Cadastrar nova cliente">
              <UserPlus size={16} aria-hidden />
            </Botao>
          </div>
        </div>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold">Desconto no pedido</span>
          <div className="flex gap-2">
            <div className="flex shrink-0 rounded-lg border border-linha p-0.5" role="group" aria-label="Tipo de desconto">
              {(["reais", "percentual"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={modoDesconto === m} onClick={() => setModoDesconto(m)} className={`rounded-md px-2.5 text-xs font-semibold ${modoDesconto === m ? "bg-marrom text-creme" : "text-texto-suave"}`}>
                  {m === "reais" ? "R$" : "%"}
                </button>
              ))}
            </div>
            <input className={`${CLASSE_ENTRADA} text-right`} inputMode="decimal" placeholder={modoDesconto === "reais" ? "0,00" : "0"} value={descontoTexto} onChange={(e) => setDescontoTexto(e.target.value)} aria-label="Valor do desconto no pedido" />
          </div>
        </div>
        <label className="block text-xs font-semibold sm:col-span-2">
          Observações
          <input className={`${CLASSE_ENTRADA} mt-1`} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: troca em 7 dias, embalagem para presente…" />
        </label>
      </div>

      <div className="space-y-1.5 rounded-xl bg-creme/60 p-4 text-sm">
        <Linha rotulo={`Subtotal (${resumo.pecas} peça${resumo.pecas === 1 ? "" : "s"})`} valor={formatarMoeda(resumo.subtotal)} />
        {resumo.descontos > 0 && <Linha rotulo="Descontos" valor={`− ${formatarMoeda(resumo.descontos)}`} />}
        <div className="flex items-baseline justify-between border-t border-linha pt-2">
          <span className="font-semibold">Total</span>
          <span className="numeros font-serif text-3xl font-semibold text-marrom">{formatarMoeda(resumo.total)}</span>
        </div>
        {itens.length > 0 && resumo.total > 0 && (
          <div className="mt-2 space-y-1 border-t border-linha pt-2 text-xs text-texto-suave">
            <div className="mb-1 flex items-center gap-2">
              <span className="font-semibold text-texto">Prévia da margem</span>
              <Selo tipo="estimado" />
            </div>
            <Linha rotulo="Custo das peças" valor={formatarMoeda(resumo.pedido.centavos.cmv)} />
            <Linha rotulo={`Taxas e impostos (${formatarPercentual(resumo.dv)}${forma?.taxaFixaCentavos ? " + fixa" : ""})`} valor={formatarMoeda(resumo.pedido.centavos.variaveis)} />
            <Linha rotulo={`Margem de contribuição (${formatarPercentual(resumo.margemContribuicao)})`} valor={formatarMoeda(resumo.pedido.centavos.margemContribuicao)} forte />
            <Linha rotulo="Rateio das despesas fixas" valor={formatarMoeda(resumo.pedido.centavos.rateioFixo)} />
            <Linha
              rotulo={`Resultado estimado (${formatarPercentual(resumo.margemResultado)})`}
              valor={formatarMoeda(resumo.pedido.centavos.resultadoEstimado)}
              forte
              alerta={resumo.pedido.centavos.resultadoEstimado < 0}
            />
          </div>
        )}
      </div>

      {semPreco.length > 0 && (
        <Aviso tipo="alerta" titulo="Peça com preço zero">
          {semPreco.map((i) => i.descricao).join(", ")}. Confira antes de confirmar.
        </Aviso>
      )}
      {resumo.semEstoque.length > 0 && (
        <Aviso tipo="alerta" titulo="Saldo insuficiente no sistema">
          <p>{resumo.semEstoque.join(", ")}.</p>
          <div className="mt-2">
            <CaixaMarcacao rotulo="Vender mesmo assim (o saldo fica negativo até a próxima entrada ou contagem)" checked={permitirNegativo} onChange={(e) => setPermitirNegativo(e.target.checked)} />
          </div>
        </Aviso>
      )}
      {resumo.pedido.centavos.resultadoEstimado < 0 && itens.length > 0 && resumo.total > 0 && (
        <Aviso tipo="alerta" titulo="Venda com prejuízo estimado">
          Com esses descontos e taxas, a venda não cobre o custo e a parte das despesas fixas.
        </Aviso>
      )}
      {erro && (
        <p className="text-sm text-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <Botao variante="secundario" onClick={limpar} disabled={itens.length === 0 || pendente}>
          <Trash2 size={16} aria-hidden /> Limpar
        </Botao>
        <Botao className="flex-1" onClick={confirmar} disabled={itens.length === 0} carregando={pendente}>
          Confirmar venda · {formatarMoeda(resumo.total)}
        </Botao>
      </div>
    </div>
  );

  return (
    <>
      <div className="grid gap-6 pb-24 lg:grid-cols-[minmax(0,1fr)_26rem] lg:pb-0">
        <Catalogo pecas={pecas} noCarrinho={noCarrinho} aoAdicionar={adicionar} />
        <Cartao className="hidden self-start p-5 lg:sticky lg:top-6 lg:block">
          <h2 className="mb-4 font-serif text-2xl font-semibold text-marrom">Carrinho</h2>
          {carrinho}
        </Cartao>
      </div>

      {/* Celular e tablet: barra fixa com o total e o carrinho em janela */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-papel p-3 lg:hidden">
        <button type="button" onClick={() => setCarrinhoAberto(true)} className="flex w-full items-center justify-between rounded-xl bg-marrom px-4 py-3 text-creme">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingBag size={18} aria-hidden /> Carrinho ({resumo.pecas})
          </span>
          <span className="numeros font-serif text-xl">{formatarMoeda(resumo.total)}</span>
        </button>
      </div>
      <Dialogo aberto={carrinhoAberto} aoFechar={() => setCarrinhoAberto(false)} titulo="Carrinho" largura="sm:max-w-xl">
        {carrinho}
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

function Linha({ rotulo, valor, forte, alerta }: { rotulo: string; valor: string; forte?: boolean; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span>{rotulo}</span>
      <span className={`numeros ${forte ? "font-semibold text-texto" : ""} ${alerta ? "text-status-prejuizo" : ""}`}>{valor}</span>
    </div>
  );
}
