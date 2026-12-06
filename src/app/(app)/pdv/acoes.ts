"use server";

import { revalidatePath } from "next/cache";
import { funcaoAusente, traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { esquemaDevolucao, esquemaVenda } from "@/lib/validacao/operacao";

function revalidar() {
  for (const r of ["/pdv", "/pdv/pedidos", "/estoque", "/clientes", "/dashboard"]) revalidatePath(r);
}

export async function confirmarVenda(dados: unknown): Promise<ResultadoAcao<{ id: string; numero: number | null }>> {
  const v = esquemaVenda.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira a venda." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const d = v.data;
  const comuns = {
    p_itens: d.itens,
    p_canal_id: d.canal_id ?? undefined,
    p_cliente_id: d.cliente_id ?? undefined,
    p_desconto_pedido_centavos: d.desconto_pedido_centavos,
    p_permitir_estoque_negativo: d.permitir_estoque_negativo,
    p_observacoes: d.observacoes ?? undefined,
  };
  // Toda venda passa por registrar_venda_completa (migration 0010/0011): idempotente pela chave,
  // recusa a mesma chave com dados diferentes e grava pedido, itens, pagamentos e estoque numa transação.
  const total = totalVenda(d);
  const pagamentos = d.pagamentos?.length
    ? d.pagamentos
    : d.forma_pagamento_id && total > 0
      ? [{ forma_pagamento_id: d.forma_pagamento_id, valor_centavos: total, parcelas: 1 }]
      : [];
  if (total > 0 && pagamentos.length === 0) return { ok: false, erro: "Escolha a forma de pagamento." };
  const r = await sessao.supabase.rpc("registrar_venda_completa", { p_chave: d.chave, p_pagamentos: pagamentos, ...comuns });
  const { data: id, error } = r;
  if (funcaoAusente(error)) return { ok: false, erro: "O banco precisa da atualização (migrations 0010 e 0011). Veja o README." };
  if (error || !id) return { ok: false, erro: traduzirErroBanco(error) };
  const { data: pedido } = await sessao.supabase.from("pedidos").select("numero").eq("id", id).maybeSingle();
  revalidar();
  const numero = pedido ? Number(pedido.numero) : null;
  return { ok: true, mensagem: numero ? `Venda nº ${numero} registrada.` : "Venda registrada.", dados: { id, numero } };
}

function totalVenda(d: { itens: { quantidade: number; preco_unitario_centavos: number; desconto_centavos: number }[]; desconto_pedido_centavos: number }) {
  return d.itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos - i.desconto_centavos, 0) - d.desconto_pedido_centavos;
}

/**
 * Consulta se a venda desta chave já foi gravada. Usada quando a resposta se perdeu (internet caiu,
 * página recarregou): antes de deixar tentar de novo, o PDV pergunta ao banco.
 */
export async function consultarVenda(chave: string): Promise<ResultadoAcao<{ id: string; numero: number | null } | null>> {
  if (!/^[0-9a-f-]{36}$/i.test(chave)) return { ok: false, erro: "Chave inválida." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.from("pedidos").select("id, numero").eq("chave_idempotencia", chave).maybeSingle();
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  return { ok: true, dados: data ? { id: data.id, numero: data.numero === null ? null : Number(data.numero) } : null };
}

export async function cancelarPedido(id: string, motivo: string): Promise<ResultadoAcao> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, erro: "Pedido inválido." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.rpc("cancelar_pedido", { p_pedido_id: id, p_motivo: motivo.trim().slice(0, 300) || undefined });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar();
  revalidatePath(`/pdv/pedidos/${id}`);
  return { ok: true, mensagem: "Pedido cancelado. As peças voltaram para o estoque." };
}

export async function registrarDevolucao(dados: unknown): Promise<ResultadoAcao<{ id: string; destino: "reembolso" | "vale"; valorCentavos: number }>> {
  const v = esquemaDevolucao.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira a devolução." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const d = v.data;
  const { data: id, error } = await sessao.supabase.rpc("registrar_devolucao", {
    p_chave: d.chave,
    p_pedido_id: d.pedido_id,
    p_itens: d.itens,
    p_tipo: d.tipo,
    p_destino: d.destino,
    p_forma_pagamento_id: d.forma_pagamento_id ?? undefined,
    p_motivo: d.motivo ?? undefined,
  });
  if (funcaoAusente(error)) return { ok: false, erro: "Trocas e devoluções precisam da atualização do banco (migration 0010)." };
  if (error || !id) return { ok: false, erro: traduzirErroBanco(error) };
  const { data: dev } = await sessao.supabase.from("devolucoes").select("valor_centavos").eq("id", id).maybeSingle();
  revalidar();
  revalidatePath(`/pdv/pedidos/${d.pedido_id}`);
  revalidatePath("/caixa");
  const valorCentavos = Number(dev?.valor_centavos ?? 0);
  return {
    ok: true,
    mensagem: d.destino === "vale" ? "Devolução registrada. O valor virou vale-troca." : "Devolução registrada.",
    dados: { id, destino: d.destino, valorCentavos },
  };
}
