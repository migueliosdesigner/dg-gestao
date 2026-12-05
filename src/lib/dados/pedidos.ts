import "server-only";
import type { PedidoGravado } from "@/lib/pdv/pedidos";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { exigir } from "./consultas";

export interface PedidoDaLista extends PedidoGravado {
  numero: number;
  forma_pagamento_id: string | null;
  canal_id: string | null;
  observacoes: string | null;
}

const COLUNAS = "id, numero, cliente_id, canal_id, forma_pagamento_id, data, status, desconto_pedido_centavos, observacoes, pedido_itens(quantidade, preco_unitario_centavos, desconto_centavos)";

export async function listarPedidos(supabase: ClienteSupabase, opcoes: { desde?: string; clienteId?: string; limite?: number } = {}): Promise<PedidoDaLista[]> {
  let q = supabase.from("pedidos").select(COLUNAS).order("data", { ascending: false });
  if (opcoes.desde) q = q.gte("data", opcoes.desde);
  if (opcoes.clienteId) q = q.eq("cliente_id", opcoes.clienteId);
  if (opcoes.limite) q = q.limit(opcoes.limite);
  const linhas = exigir(await q, "pedidos");
  return linhas.map((p) => ({
    id: p.id,
    numero: Number(p.numero),
    cliente_id: p.cliente_id,
    canal_id: p.canal_id,
    forma_pagamento_id: p.forma_pagamento_id,
    data: p.data,
    status: p.status as PedidoGravado["status"],
    desconto_pedido_centavos: Number(p.desconto_pedido_centavos),
    observacoes: p.observacoes,
    itens: (p.pedido_itens ?? []).map((i) => ({
      quantidade: i.quantidade,
      preco_unitario_centavos: Number(i.preco_unitario_centavos),
      desconto_centavos: Number(i.desconto_centavos),
    })),
  }));
}
