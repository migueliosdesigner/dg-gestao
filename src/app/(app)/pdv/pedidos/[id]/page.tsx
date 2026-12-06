import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Etiqueta, Selo } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import { exigir } from "@/lib/dados/consultas";
import { formatarDataHora, formatarMoeda, formatarPercentual } from "@/lib/formatos";
import { calcularPedidoGravado } from "@/lib/pdv/pedidos";
import { obterSessao } from "@/lib/supabase/sessao";
import { CancelarPedido } from "./cancelar";
import { DevolverPedido } from "./devolver";

export const metadata: Metadata = { title: "Pedido" };

const voltar = (
  <Link href="/pdv/pedidos" className="text-sm text-texto-suave hover:text-texto">
    ← Pedidos
  </Link>
);

async function carregar(id: string) {
  const { supabase } = await obterSessao();
  const { data: pedido, error } = await supabase.from("pedidos").select("*").eq("id", id).maybeSingle();
  if (error) exigir({ data: null, error }, "pedido");
  if (!pedido) return null;
  const [itens, cliente, forma, canal, pagamentos, devolucoes, formas] = await Promise.all([
    supabase.from("pedido_itens").select("*").eq("pedido_id", id).then((r) => exigir(r, "itens do pedido")),
    pedido.cliente_id ? supabase.from("clientes").select("id, nome, telefone").eq("id", pedido.cliente_id).maybeSingle().then((r) => r.data) : null,
    pedido.forma_pagamento_id ? supabase.from("formas_pagamento").select("nome").eq("id", pedido.forma_pagamento_id).maybeSingle().then((r) => r.data) : null,
    pedido.canal_id ? supabase.from("canais_venda").select("nome").eq("id", pedido.canal_id).maybeSingle().then((r) => r.data) : null,
    // Sem a migration 0010 essas tabelas não existem: a página mostra só a forma do pedido.
    supabase.from("pedido_pagamentos").select("id, valor_centavos, parcelas, forma_nome_snapshot, devolucao_id").eq("pedido_id", id).then((r) => r.data ?? []),
    supabase
      .from("devolucoes")
      .select("id, numero, data, tipo, destino, valor_centavos, motivo, formas_pagamento(nome), devolucao_itens(pedido_item_id, quantidade, voltou_estoque)")
      .eq("pedido_id", id)
      .order("data")
      .then((r) => (r.error ? null : r.data)),
    supabase.from("formas_pagamento").select("id, nome").eq("ativa", true).order("nome").then((r) => r.data ?? []),
  ]);
  return { pedido, itens, cliente, forma, canal, pagamentos, devolucoes, formas };
}

export default async function PaginaPedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let dados: Awaited<ReturnType<typeof carregar>>;
  try {
    dados = await carregar(id);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Pedido" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  if (!dados) notFound();
  const { pedido: p, itens, cliente, forma, canal, pagamentos, devolucoes, formas } = dados;
  const n = (v: number | string) => Number(v);
  const itensNum = itens.map((i) => ({
    ...i,
    preco_unitario_centavos: n(i.preco_unitario_centavos),
    desconto_centavos: n(i.desconto_centavos),
    custo_unitario_snapshot_centavos: n(i.custo_unitario_snapshot_centavos),
    fixo_por_peca_snapshot_centavos: n(i.fixo_por_peca_snapshot_centavos),
  }));
  const r = calcularPedidoGravado(
    {
      desconto_pedido_centavos: n(p.desconto_pedido_centavos),
      taxa_pagamento_snapshot: n(p.taxa_pagamento_snapshot),
      taxa_fixa_pagamento_snapshot_centavos: n(p.taxa_fixa_pagamento_snapshot_centavos),
      taxa_canal_snapshot: n(p.taxa_canal_snapshot),
      comissao_snapshot: n(p.comissao_snapshot),
      imposto_snapshot: n(p.imposto_snapshot),
      rf_snapshot: n(p.rf_snapshot),
    },
    itensNum,
  );
  const c = r.centavos;
  const pct = (v: number) => (c.receita > 0 ? formatarPercentual(v / c.receita) : "—");
  const cancelado = p.status === "cancelado";
  const pecas = itensNum.reduce((t, i) => t + i.quantidade, 0);
  const subtotal = itensNum.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos, 0);
  const devolvido = new Map<string, number>();
  for (const d of devolucoes ?? []) for (const di of d.devolucao_itens) devolvido.set(di.pedido_item_id, (devolvido.get(di.pedido_item_id) ?? 0) + di.quantidade);
  const temDevolucao = (devolucoes?.length ?? 0) > 0;
  const totalDevolvido = (devolucoes ?? []).reduce((t, d) => t + Number(d.valor_centavos), 0);
  const descricaoItem = new Map(itensNum.map((i) => [i.id, i.descricao_snapshot]));

  return (
    <>
      <CabecalhoPagina
        titulo={`Pedido #${p.numero}`}
        voltar={voltar}
        descricao={`${formatarDataHora(p.data)} · ${forma?.nome ?? "Sem forma de pagamento"}${canal ? ` · ${canal.nome}` : ""}`}
        acoes={
          !cancelado ? (
            <div className="flex flex-wrap gap-2">
              {devolucoes !== null && (
                <DevolverPedido
                  pedidoId={p.id}
                  numero={Number(p.numero)}
                  descontoPedidoCentavos={n(p.desconto_pedido_centavos)}
                  formas={formas}
                  itens={itensNum.map((i) => ({ id: i.id, descricao: i.descricao_snapshot, quantidade: i.quantidade, preco_unitario_centavos: i.preco_unitario_centavos, desconto_centavos: i.desconto_centavos, restante: i.quantidade - (devolvido.get(i.id) ?? 0) }))}
                />
              )}
              {!temDevolucao && <CancelarPedido id={p.id} numero={Number(p.numero)} pecas={pecas} />}
            </div>
          ) : undefined
        }
      />
      {cancelado && (
        <div className="mb-4">
          <Aviso tipo="erro" titulo="Pedido cancelado">
            As peças voltaram para o estoque e este pedido não conta no faturamento.
          </Aviso>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Cartao>
          <CabecalhoCartao titulo="Peças" descricao="Preço, desconto e custo gravados no momento da venda." />
          <Tabela>
            <thead>
              <tr>
                <Th>Peça</Th>
                <Th alinhar="direita">Qtd.</Th>
                <Th alinhar="direita">Preço</Th>
                <Th alinhar="direita">Desconto</Th>
                <Th alinhar="direita">Custo unit.</Th>
                <Th alinhar="direita">Total</Th>
              </tr>
            </thead>
            <tbody>
              {itensNum.map((i) => (
                <tr key={i.id}>
                  <Td>{i.descricao_snapshot}</Td>
                  <Td alinhar="direita" className="numeros">
                    {i.quantidade}
                  </Td>
                  <Td alinhar="direita" className="numeros">
                    {formatarMoeda(i.preco_unitario_centavos)}
                  </Td>
                  <Td alinhar="direita" className="numeros">
                    {i.desconto_centavos ? formatarMoeda(i.desconto_centavos) : "—"}
                  </Td>
                  <Td alinhar="direita" className="numeros text-texto-suave">
                    {formatarMoeda(i.custo_unitario_snapshot_centavos)}
                  </Td>
                  <Td alinhar="direita" className="numeros font-semibold">
                    {formatarMoeda(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          {p.observacoes && <p className="whitespace-pre-line border-t border-linha px-5 py-3 text-sm text-texto-suave">{p.observacoes}</p>}
        </Cartao>

        <div className="space-y-6">
          <Cartao className="p-5 text-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-marrom">Resultado da venda</h2>
              <Selo tipo="realizado" />
            </div>
            <dl className="space-y-1.5">
              <Linha rotulo="Subtotal" valor={formatarMoeda(subtotal)} />
              {subtotal !== c.receita && <Linha rotulo="Descontos" valor={`− ${formatarMoeda(subtotal - c.receita)}`} />}
              <Linha rotulo="Total recebido" valor={formatarMoeda(c.receita)} forte />
              <Linha rotulo="Custo das peças" valor={`− ${formatarMoeda(c.cmv)}`} />
              <Linha rotulo={`Taxas e impostos (${formatarPercentual(r.dv)})`} valor={`− ${formatarMoeda(c.variaveis)}`} />
              <Linha rotulo={`Margem de contribuição (${pct(c.margemContribuicao)})`} valor={formatarMoeda(c.margemContribuicao)} forte />
              <Linha rotulo="Parte das despesas fixas" valor={`− ${formatarMoeda(c.rateioFixo)}`} />
              <Linha rotulo={`Resultado (${pct(c.resultadoEstimado)})`} valor={formatarMoeda(c.resultadoEstimado)} forte alerta={c.resultadoEstimado < 0} />
            </dl>
            <p className="mt-3 text-xs text-texto-suave">
              Taxas gravadas: imposto {formatarPercentual(n(p.imposto_snapshot))}, pagamento {formatarPercentual(n(p.taxa_pagamento_snapshot))}
              {n(p.taxa_fixa_pagamento_snapshot_centavos) ? ` + ${formatarMoeda(n(p.taxa_fixa_pagamento_snapshot_centavos))}` : ""}, canal {formatarPercentual(n(p.taxa_canal_snapshot))}, comissão{" "}
              {formatarPercentual(n(p.comissao_snapshot))}, rateio {formatarPercentual(n(p.rf_snapshot))}.
            </p>
          </Cartao>
          {pagamentos.length > 0 && (
            <Cartao className="p-5 text-sm">
              <h2 className="mb-2 font-serif text-xl font-semibold text-marrom">Pagamento</h2>
              <dl className="space-y-1.5">
                {pagamentos.map((pg) => (
                  <Linha key={pg.id} rotulo={`${pg.forma_nome_snapshot ?? "Forma removida"}${pg.parcelas > 1 ? ` em ${pg.parcelas}x` : ""}`} valor={formatarMoeda(n(pg.valor_centavos))} />
                ))}
              </dl>
            </Cartao>
          )}
          {temDevolucao && (
            <Cartao className="p-5 text-sm">
              <h2 className="mb-2 font-serif text-xl font-semibold text-marrom">Trocas e devoluções</h2>
              <ul className="space-y-3">
                {devolucoes!.map((d) => (
                  <li key={d.id} className="border-b border-linha pb-3 last:border-0 last:pb-0">
                    <p className="flex justify-between gap-2 font-semibold">
                      <span>
                        {d.tipo === "troca" ? "Troca" : "Devolução"} nº {d.numero}
                      </span>
                      <span className="numeros">− {formatarMoeda(n(d.valor_centavos))}</span>
                    </p>
                    <p className="text-xs text-texto-suave">
                      {formatarDataHora(d.data)} · {d.destino === "vale" ? "virou vale-troca" : `devolvido em ${d.formas_pagamento?.nome ?? "—"}`}
                    </p>
                    <ul className="mt-1 text-xs">
                      {d.devolucao_itens.map((di) => (
                        <li key={di.pedido_item_id}>
                          {di.quantidade}× {descricaoItem.get(di.pedido_item_id) ?? "peça"}
                          {!di.voltou_estoque && <span className="text-status-abaixo"> · com defeito, fora do estoque</span>}
                        </li>
                      ))}
                    </ul>
                    {d.motivo && <p className="mt-1 text-xs italic text-texto-suave">{d.motivo}</p>}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-texto-suave">
                Total devolvido: <strong className="numeros text-texto">{formatarMoeda(totalDevolvido)}</strong>. O resultado acima é o da venda original; os relatórios descontam a devolução no dia em que ela aconteceu.
              </p>
            </Cartao>
          )}
          <Cartao className="p-5 text-sm">
            <h2 className="mb-2 font-serif text-xl font-semibold text-marrom">Cliente</h2>
            {cliente ? (
              <p>
                {cliente.nome}
                {cliente.telefone && <span className="block text-xs text-texto-suave">{cliente.telefone}</span>}
              </p>
            ) : (
              <p className="text-texto-suave">Venda sem cliente identificada.</p>
            )}
            <p className="mt-3">{cancelado ? <Etiqueta tom="erro">Cancelado</Etiqueta> : <Etiqueta tom="ok">Concluído</Etiqueta>}</p>
          </Cartao>
        </div>
      </div>
    </>
  );
}

function Linha({ rotulo, valor, forte, alerta }: { rotulo: string; valor: string; forte?: boolean; alerta?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${forte ? "border-t border-linha pt-1.5 font-semibold" : "text-texto-suave"}`}>
      <dt>{rotulo}</dt>
      <dd className={`numeros ${alerta ? "text-status-prejuizo" : forte ? "text-texto" : ""}`}>{valor}</dd>
    </div>
  );
}
