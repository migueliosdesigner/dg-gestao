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
  const pagamentos = d.pagamentos ?? (d.forma_pagamento_id ? null : []);
  // Pagamento em várias formas e vale-troca (migration 0010). Banco antigo: só uma forma, sem vale.
  let r = d.chave && pagamentos?.length ? await sessao.supabase.rpc("registrar_venda_completa", { p_chave: d.chave, p_pagamentos: pagamentos, ...comuns }) : null;
  if (r && funcaoAusente(r.error)) {
    const formas = pagamentos!.filter((p) => "forma_pagamento_id" in p);
    if (formas.length !== pagamentos!.length || formas.length > 1)
      return { ok: false, erro: "Pagamento dividido e vale-troca precisam da atualização do banco (migration 0010). Por enquanto, use uma forma só." };
    r = null;
  }
  if (!r) {
    const forma = d.forma_pagamento_id ?? (pagamentos?.[0] && "forma_pagamento_id" in pagamentos[0] ? pagamentos[0].forma_pagamento_id : null);
    if (!forma) return { ok: false, erro: "Escolha a forma de pagamento." };
    const args = { ...comuns, p_forma_pagamento_id: forma };
    // Com chave, o banco grava uma vez só mesmo se o envio se repetir (migration 0008).
    r = d.chave ? await sessao.supabase.rpc("registrar_venda_unica", { p_chave: d.chave, ...args }) : null;
    if (!r || funcaoAusente(r.error)) r = await sessao.supabase.rpc("registrar_venda", args);
  }
  const { data: id, error } = r;
  if (error || !id) return { ok: false, erro: traduzirErroBanco(error) };
  const { data: pedido } = await sessao.supabase.from("pedidos").select("numero").eq("id", id).maybeSingle();
  revalidar();
  const numero = pedido ? Number(pedido.numero) : null;
  return { ok: true, mensagem: numero ? `Venda nº ${numero} registrada.` : "Venda registrada.", dados: { id, numero } };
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
