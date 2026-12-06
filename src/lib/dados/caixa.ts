import "server-only";
import type { PagamentoDoDia, ReembolsoDoDia } from "@/lib/caixa/resumo";
import { totalDoPedido } from "@/lib/pdv/pedidos";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { exigir } from "./consultas";

export interface FechamentoSalvo {
  abertura_centavos: number;
  retiradas_centavos: number;
  contado_dinheiro_centavos: number;
  esperado_dinheiro_centavos: number;
  diferenca_centavos: number;
  observacoes: string | null;
  atualizado_em: string;
}

export interface DadosCaixa {
  /** false sem a migration 0010: dá para ver os números, mas não salvar o fechamento. */
  disponivel: boolean;
  vendas: number;
  pagamentos: PagamentoDoDia[];
  reembolsos: ReembolsoDoDia[];
  fechamento: FechamentoSalvo | null;
}

const proximoDia = (dia: string) => new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10) + 1)).toISOString().slice(0, 10);

/** Vendas concluídas, pagamentos e reembolsos de um dia de São Paulo (UTC−3). */
export async function carregarCaixa(supabase: ClienteSupabase, dia: string): Promise<DadosCaixa> {
  const de = `${dia}T00:00:00-03:00`;
  const ate = `${proximoDia(dia)}T00:00:00-03:00`;
  const base = "id, desconto_pedido_centavos, formas_pagamento(nome), pedido_itens(quantidade, preco_unitario_centavos, desconto_centavos)";
  const comPagamentos = await supabase.from("pedidos").select(`${base}, pedido_pagamentos(valor_centavos, forma_nome_snapshot, devolucao_id)`).eq("status", "concluido").gte("data", de).lt("data", ate);
  const disponivel = !comPagamentos.error;
  const pedidos = disponivel
    ? comPagamentos.data
    : exigir(await supabase.from("pedidos").select(base).eq("status", "concluido").gte("data", de).lt("data", ate), "vendas do dia").map((p) => ({ ...p, pedido_pagamentos: [] as { valor_centavos: number; forma_nome_snapshot: string | null; devolucao_id: string | null }[] }));

  const pagamentos: PagamentoDoDia[] = [];
  for (const p of pedidos) {
    if (p.pedido_pagamentos.length) {
      for (const pg of p.pedido_pagamentos) pagamentos.push({ forma: pg.devolucao_id ? "Vale-troca" : (pg.forma_nome_snapshot ?? "Sem forma"), valorCentavos: Number(pg.valor_centavos), vale: !!pg.devolucao_id });
    } else {
      // Venda gravada sem a linha de pagamento (banco antigo): tudo na forma do pedido.
      const total = totalDoPedido({ desconto_pedido_centavos: Number(p.desconto_pedido_centavos), itens: p.pedido_itens.map((i) => ({ quantidade: i.quantidade, preco_unitario_centavos: Number(i.preco_unitario_centavos), desconto_centavos: Number(i.desconto_centavos) })) });
      if (total > 0) pagamentos.push({ forma: p.formas_pagamento?.nome ?? "Sem forma", valorCentavos: total });
    }
  }

  let reembolsos: ReembolsoDoDia[] = [];
  let fechamento: FechamentoSalvo | null = null;
  if (disponivel) {
    const [devs, fech] = await Promise.all([
      supabase.from("devolucoes").select("valor_centavos, formas_pagamento(nome)").eq("destino", "reembolso").gte("data", de).lt("data", ate),
      supabase.from("fechamentos_caixa").select("abertura_centavos, retiradas_centavos, contado_dinheiro_centavos, esperado_dinheiro_centavos, diferenca_centavos, observacoes, atualizado_em").eq("dia", dia).maybeSingle(),
    ]);
    reembolsos = (devs.data ?? []).map((d) => ({ forma: d.formas_pagamento?.nome ?? "Sem forma", valorCentavos: Number(d.valor_centavos) }));
    if (fech.data)
      fechamento = {
        abertura_centavos: Number(fech.data.abertura_centavos),
        retiradas_centavos: Number(fech.data.retiradas_centavos),
        contado_dinheiro_centavos: Number(fech.data.contado_dinheiro_centavos),
        esperado_dinheiro_centavos: Number(fech.data.esperado_dinheiro_centavos),
        diferenca_centavos: Number(fech.data.diferenca_centavos),
        observacoes: fech.data.observacoes,
        atualizado_em: fech.data.atualizado_em,
      };
  }
  return { disponivel, vendas: pedidos.length, pagamentos, reembolsos, fechamento };
}
