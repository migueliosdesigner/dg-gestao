import "server-only";
import type { ClienteSupabase } from "@/lib/supabase/sessao";

export interface ValeAberto {
  id: string;
  numero: number;
  data: string;
  cliente: string | null;
  clienteId: string | null;
  valorCentavos: number;
  saldoCentavos: number;
}

/**
 * Vales-troca com saldo: valor da devolução − o que já pagou de compras não canceladas.
 * Sem a migration 0010 (tabela ausente), devolve lista vazia: a venda segue sem vale.
 */
export async function listarValesAbertos(supabase: ClienteSupabase): Promise<ValeAberto[]> {
  const [devs, usos] = await Promise.all([
    supabase.from("devolucoes").select("id, numero, data, valor_centavos, pedidos(cliente_id, clientes(nome))").eq("destino", "vale").order("data", { ascending: false }),
    supabase.from("pedido_pagamentos").select("devolucao_id, valor_centavos, pedidos(status)").not("devolucao_id", "is", null),
  ]);
  if (devs.error || usos.error) return [];
  const usado = new Map<string, number>();
  for (const u of usos.data) {
    if (!u.devolucao_id || u.pedidos?.status === "cancelado") continue;
    usado.set(u.devolucao_id, (usado.get(u.devolucao_id) ?? 0) + Number(u.valor_centavos));
  }
  return devs.data
    .map((d) => ({
      id: d.id,
      numero: Number(d.numero),
      data: d.data,
      cliente: d.pedidos?.clientes?.nome ?? null,
      clienteId: d.pedidos?.cliente_id ?? null,
      valorCentavos: Number(d.valor_centavos),
      saldoCentavos: Number(d.valor_centavos) - (usado.get(d.id) ?? 0),
    }))
    .filter((v) => v.saldoCentavos > 0);
}
