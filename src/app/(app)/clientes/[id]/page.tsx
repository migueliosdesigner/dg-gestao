import { Cake, MessageCircle, Ticket } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoCartao, Cartao, CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Etiqueta } from "@/components/ui/selo";
import { mensagensProntas, diasDesde } from "@/lib/clientes/mensagens";
import { exigir } from "@/lib/dados/consultas";
import { listarValesAbertos } from "@/lib/dados/devolucoes";
import { listarPedidos } from "@/lib/dados/pedidos";
import { formatarData, formatarDataHora, formatarMoeda, formatarNumero } from "@/lib/formatos";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { totalDoPedido } from "@/lib/pdv/pedidos";
import { obterSessao } from "@/lib/supabase/sessao";
import { formatarTelefone, linkWhatsApp } from "@/lib/whatsapp";
import { EditarCliente } from "./acoes-cliente";

export const metadata: Metadata = { title: "Cliente" };

const voltar = (
  <Link href="/clientes" className="text-sm text-texto-suave hover:text-texto">
    ← Clientes
  </Link>
);

async function carregar(id: string) {
  const { supabase } = await obterSessao();
  const { data: cliente, error } = await supabase.from("clientes").select("*").eq("id", id).maybeSingle();
  if (error) exigir({ data: null, error }, "cliente");
  if (!cliente) return null;
  const pedidos = await listarPedidos(supabase, { clienteId: id });
  const ids = pedidos.map((p) => p.id);
  const [itens, devolucoes, vales] = await Promise.all([
    ids.length ? supabase.from("pedido_itens").select("pedido_id, descricao_snapshot, quantidade").in("pedido_id", ids).then((r) => r.data ?? []) : [],
    ids.length ? supabase.from("devolucoes").select("pedido_id, valor_centavos").in("pedido_id", ids).then((r) => r.data ?? []) : [],
    listarValesAbertos(supabase),
  ]);
  return { cliente, pedidos, itens, devolucoes, vales: vales.filter((v) => v.clienteId === id) };
}

export default async function PaginaCliente({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let dados: Awaited<ReturnType<typeof carregar>>;
  try {
    dados = await carregar(id);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Cliente" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  if (!dados) notFound();
  const { cliente: c, pedidos, itens, devolucoes, vales } = dados;
  const hoje = diaEmSaoPaulo(new Date());
  const concluidos = pedidos.filter((p) => p.status === "concluido");
  const devolvidoPorPedido = new Map<string, number>();
  for (const d of devolucoes) devolvidoPorPedido.set(d.pedido_id, (devolvidoPorPedido.get(d.pedido_id) ?? 0) + Number(d.valor_centavos));
  const totalComprado = concluidos.reduce((t, p) => t + totalDoPedido(p) - (devolvidoPorPedido.get(p.id) ?? 0), 0);
  const ultima = concluidos[0]?.data ?? null;
  const dias = diasDesde(ultima, hoje);
  const saldoVale = vales.reduce((t, v) => t + v.saldoCentavos, 0);
  const mensagens = mensagensProntas({ nome: c.nome, aniversario: c.data_nascimento, diasSemComprar: dias, saldoValeCentavos: saldoVale, tamanhos: c.tamanhos ?? null, hoje });
  const temWhats = !!linkWhatsApp(c.telefone);
  const pecas = new Map<string, number>();
  const concluidosIds = new Set(concluidos.map((p) => p.id));
  for (const i of itens) if (concluidosIds.has(i.pedido_id)) pecas.set(i.descricao_snapshot, (pecas.get(i.descricao_snapshot) ?? 0) + i.quantidade);

  return (
    <>
      <CabecalhoPagina
        titulo={c.nome}
        voltar={voltar}
        descricao={[formatarTelefone(c.telefone), c.instagram && `@${c.instagram}`, c.cidade && `${c.cidade}${c.uf ? `/${c.uf}` : ""}`].filter(Boolean).join(" · ") || undefined}
        acoes={<EditarCliente cliente={c} />}
      />
      {!c.ativo && (
        <div className="mb-4">
          <Aviso tipo="alerta">Cliente desativada: não aparece na lista da venda.</Aviso>
        </div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Total comprado" valor={formatarMoeda(totalComprado)} tipo="realizado" detalhe={devolvidoPorPedido.size ? "Já sem as devoluções" : undefined} />
        <CartaoKpi rotulo="Compras" valor={formatarNumero(concluidos.length)} detalhe={concluidos.length ? `Ticket médio ${formatarMoeda(Math.round(totalComprado / concluidos.length))}` : "Nenhuma ainda"} />
        <CartaoKpi rotulo="Última compra" valor={ultima ? formatarData(ultima) : "—"} detalhe={dias === null ? undefined : dias === 0 ? "Hoje" : `Há ${dias} dia(s)`} destaque={dias !== null && dias >= 90 ? "alerta" : "normal"} />
        <CartaoKpi rotulo="Vale-troca" valor={formatarMoeda(saldoVale)} icone={Ticket} detalhe={vales.length ? `${vales.length} vale(s) com saldo` : "Sem vale"} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Cartao>
            <CabecalhoCartao titulo="Compras" descricao="Toque numa compra para ver as peças, trocar ou devolver." />
            {pedidos.length === 0 ? (
              <p className="p-5 text-sm text-texto-suave">Nenhuma compra registrada. Escolha esta cliente na tela de venda para o histórico aparecer aqui.</p>
            ) : (
              <ul className="divide-y divide-linha">
                {pedidos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/pdv/pedidos/${p.id}`} className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 hover:bg-creme/60">
                      <span>
                        <span className="font-semibold">Pedido #{p.numero}</span>
                        <span className="block text-xs text-texto-suave">
                          {formatarDataHora(p.data)} · {p.itens.reduce((t, i) => t + i.quantidade, 0)} peça(s)
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="numeros block font-semibold">{formatarMoeda(totalDoPedido(p))}</span>
                        {p.status === "cancelado" ? <Etiqueta tom="erro">Cancelado</Etiqueta> : devolvidoPorPedido.has(p.id) ? <Etiqueta tom="alerta">Com devolução</Etiqueta> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
          {pecas.size > 0 && (
            <Cartao className="p-5">
              <h2 className="mb-2 font-serif text-xl font-semibold text-marrom">Peças que já levou</h2>
              <ul className="flex flex-wrap gap-2 text-sm">
                {[...pecas.entries()].slice(0, 30).map(([d, q]) => (
                  <li key={d} className="rounded-full bg-creme px-3 py-1">
                    {d}
                    {q > 1 && <span className="text-texto-suave"> ×{q}</span>}
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </div>

        <div className="space-y-6">
          <Cartao className="p-5 text-sm">
            <h2 className="mb-3 font-serif text-xl font-semibold text-marrom">Sobre ela</h2>
            <dl className="space-y-2">
              <Item rotulo="Tamanhos" valor={c.tamanhos} />
              <Item rotulo="Gosta de" valor={c.preferencias} />
              <Item
                rotulo="Aniversário"
                valor={
                  c.data_nascimento ? (
                    <span className="flex items-center gap-1">
                      <Cake size={14} aria-hidden className="text-caramelo" /> {formatarData(`${c.data_nascimento}T12:00:00`).slice(0, 5)}
                    </span>
                  ) : null
                }
              />
              <Item rotulo="Observações" valor={c.observacoes} />
            </dl>
          </Cartao>
          <Cartao className="p-5 text-sm">
            <h2 className="mb-1 flex items-center gap-2 font-serif text-xl font-semibold text-marrom">
              <MessageCircle size={18} aria-hidden /> Mensagens prontas
            </h2>
            {!temWhats ? (
              <p className="text-texto-suave">Cadastre um celular válido com DDD para mandar mensagens.</p>
            ) : (
              <>
                {c.aceita_mensagens === false && <p className="mb-2 font-semibold text-status-abaixo">Ela pediu para não receber novidades. Use só para assuntos da compra.</p>}
                <p className="mb-3 text-xs text-texto-suave">Abre o WhatsApp com o texto pronto. Você confere e aperta enviar.</p>
                <ul className="space-y-2">
                  {mensagens
                    .filter((m) => c.aceita_mensagens !== false || m.chave === "agradecimento" || m.chave === "vale")
                    .map((m) => (
                      <li key={m.chave}>
                        <a href={linkWhatsApp(c.telefone, m.texto)!} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-linha p-3 hover:border-caramelo">
                          <span className="block font-semibold">{m.titulo}</span>
                          <span className="line-clamp-2 text-xs text-texto-suave">{m.texto}</span>
                        </a>
                      </li>
                    ))}
                </ul>
              </>
            )}
          </Cartao>
          {vales.length > 0 && (
            <Cartao className="p-5 text-sm">
              <h2 className="mb-2 font-serif text-xl font-semibold text-marrom">Vales-troca</h2>
              <ul className="space-y-2">
                {vales.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2">
                    <span>
                      Vale nº {v.numero}
                      <span className="block text-xs text-texto-suave">de {formatarData(v.data)}</span>
                    </span>
                    <Link href={`/pdv?vale=${v.id}`} className="numeros rounded-lg bg-marrom px-3 py-2 font-semibold text-creme">
                      Usar {formatarMoeda(v.saldoCentavos)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </div>
      </div>
    </>
  );
}

function Item({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-texto-suave">{rotulo}</dt>
      <dd>{valor || <span className="text-texto-suave">—</span>}</dd>
    </div>
  );
}
