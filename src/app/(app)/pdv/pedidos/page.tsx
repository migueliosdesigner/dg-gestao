import { Download, ReceiptText, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { BotaoLink, classesBotao } from "@/components/ui/botao";
import { Cartao, CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import { exigir } from "@/lib/dados/consultas";
import { listarPedidos, type PedidoDaLista } from "@/lib/dados/pedidos";
import { formatarDataHora, formatarMoeda, formatarNumero } from "@/lib/formatos";
import { pecasDoPedido, totalDoPedido } from "@/lib/pdv/pedidos";
import { inicioDoPeriodo, PERIODOS } from "@/lib/pdv/periodo";
import { obterSessao } from "@/lib/supabase/sessao";

export const metadata: Metadata = { title: "Pedidos" };

const voltar = (
  <Link href="/pdv" className="text-sm text-texto-suave hover:text-texto">
    ← PDV
  </Link>
);

export default async function PaginaPedidos({ searchParams }: { searchParams: Promise<{ periodo?: string; status?: string }> }) {
  const sp = await searchParams;
  const periodo = PERIODOS.some((p) => p.valor === sp.periodo) ? sp.periodo! : "30d";
  const status = sp.status === "cancelado" ? "cancelado" : sp.status === "todos" ? "todos" : "concluido";
  const { supabase } = await obterSessao();
  let dados: { pedidos: PedidoDaLista[]; nomes: Map<string, string> };
  try {
    const [pedidos, clientes, formas, canais] = await Promise.all([
      listarPedidos(supabase, { desde: inicioDoPeriodo(periodo) ?? undefined, limite: 500 }),
      supabase.from("clientes").select("id, nome").then((r) => exigir(r, "clientes")),
      supabase.from("formas_pagamento").select("id, nome").then((r) => exigir(r, "formas")),
      supabase.from("canais_venda").select("id, nome").then((r) => exigir(r, "canais")),
    ]);
    dados = { pedidos, nomes: new Map([...clientes, ...formas, ...canais].map((x) => [x.id, x.nome])) };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Pedidos" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { pedidos, nomes } = dados;
  const concluidos = pedidos.filter((p) => p.status === "concluido");
  const faturamento = concluidos.reduce((t, p) => t + totalDoPedido(p), 0);
  const pecas = concluidos.reduce((t, p) => t + pecasDoPedido(p), 0);
  const cancelados = pedidos.length - concluidos.length;
  const lista = status === "todos" ? pedidos : pedidos.filter((p) => p.status === status);
  const href = (o: { periodo?: string; status?: string }) => `/pdv/pedidos?periodo=${o.periodo ?? periodo}&status=${o.status ?? status}`;
  const nome = (id: string | null) => (id ? (nomes.get(id) ?? "—") : "—");

  return (
    <>
      <CabecalhoPagina
        titulo="Pedidos"
        voltar={voltar}
        descricao="Vendas registradas no PDV. Valores vêm do que foi gravado na hora da venda."
        acoes={
          <>
          <a href="/api/planilha" download className={classesBotao("secundario")}>
            <Download size={16} aria-hidden /> Planilha
          </a>
          <BotaoLink href="/pdv">
            <ShoppingBag size={16} aria-hidden /> Nova venda
          </BotaoLink>
          </>
        }
      />
      <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Período">
        {PERIODOS.map((p) => (
          <Link key={p.valor} href={href({ periodo: p.valor })} aria-current={p.valor === periodo ? "page" : undefined} className={`rounded-full border px-3 py-1 text-xs font-semibold ${p.valor === periodo ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel text-texto-suave hover:text-texto"}`}>
            {p.rotulo}
          </Link>
        ))}
      </nav>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Faturamento" valor={formatarMoeda(faturamento)} tipo="realizado" detalhe="Pedidos concluídos, já com descontos" />
        <CartaoKpi rotulo="Pedidos" valor={formatarNumero(concluidos.length)} detalhe={cancelados ? `${cancelados} cancelado(s) fora da conta` : "Nenhum cancelado"} />
        <CartaoKpi rotulo="Ticket médio" valor={formatarMoeda(concluidos.length ? Math.round(faturamento / concluidos.length) : null)} tipo="realizado" />
        <CartaoKpi rotulo="Peças vendidas" valor={formatarNumero(pecas)} detalhe={concluidos.length ? `${(pecas / concluidos.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por pedido` : undefined} />
      </div>
      <Cartao>
        <div className="flex flex-wrap gap-1.5 border-b border-linha p-4" role="group" aria-label="Situação">
          {(
            [
              ["concluido", "Concluídos"],
              ["cancelado", "Cancelados"],
              ["todos", "Todos"],
            ] as const
          ).map(([v, r]) => (
            <Link key={v} href={href({ status: v })} aria-current={v === status ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${v === status ? "bg-creme text-texto" : "text-texto-suave hover:text-texto"}`}>
              {r}
            </Link>
          ))}
        </div>
        {lista.length === 0 ? (
          <div className="p-4">
            <EstadoVazio icone={ReceiptText} titulo="Nenhum pedido nesse período" texto="As vendas confirmadas no PDV aparecem aqui, com o detalhe de margem de cada uma." />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <Tabela>
                <thead>
                  <tr>
                    <Th>Nº</Th>
                    <Th>Data</Th>
                    <Th>Cliente</Th>
                    <Th>Pagamento</Th>
                    <Th>Canal</Th>
                    <Th alinhar="direita">Peças</Th>
                    <Th alinhar="direita">Total</Th>
                    <Th>Situação</Th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((p) => (
                    <tr key={p.id} className={`hover:bg-creme/40 ${p.status === "cancelado" ? "opacity-60" : ""}`}>
                      <Td>
                        <Link href={`/pdv/pedidos/${p.id}`} className="numeros font-semibold text-marrom hover:underline">
                          #{p.numero}
                        </Link>
                      </Td>
                      <Td className="numeros whitespace-nowrap">{formatarDataHora(p.data)}</Td>
                      <Td>{nome(p.cliente_id)}</Td>
                      <Td>{nome(p.forma_pagamento_id)}</Td>
                      <Td>{nome(p.canal_id)}</Td>
                      <Td alinhar="direita" className="numeros">
                        {pecasDoPedido(p)}
                      </Td>
                      <Td alinhar="direita" className={`numeros font-semibold ${p.status === "cancelado" ? "line-through" : ""}`}>
                        {formatarMoeda(totalDoPedido(p))}
                      </Td>
                      <Td>{p.status === "cancelado" ? <Etiqueta tom="erro">Cancelado</Etiqueta> : <Etiqueta tom="ok">Concluído</Etiqueta>}</Td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </div>
            <ul className="divide-y divide-linha md:hidden">
              {lista.map((p) => (
                <li key={p.id}>
                  <Link href={`/pdv/pedidos/${p.id}`} className={`flex items-center justify-between gap-3 p-4 ${p.status === "cancelado" ? "opacity-60" : ""}`}>
                    <span className="min-w-0">
                      <span className="numeros font-semibold text-marrom">#{p.numero}</span> <span className="text-sm">{nome(p.cliente_id)}</span>
                      <span className="block text-xs text-texto-suave">
                        {formatarDataHora(p.data)} · {nome(p.forma_pagamento_id)} · {pecasDoPedido(p)} peça(s)
                      </span>
                    </span>
                    <span className="text-right">
                      <span className={`numeros block font-semibold ${p.status === "cancelado" ? "line-through" : ""}`}>{formatarMoeda(totalDoPedido(p))}</span>
                      {p.status === "cancelado" && <Etiqueta tom="erro">Cancelado</Etiqueta>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Cartao>
    </>
  );
}
