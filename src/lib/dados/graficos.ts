import "server-only";
import { normalizarConta } from "@/lib/despesas/contas";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { deslocarMes, limitesDoMes } from "@/lib/relatorios/periodo";
import type { ContaGrafico, PagamentoGrafico } from "@/lib/relatorios/graficos";
import type { PedidoAnalise } from "@/lib/relatorios/vendas";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { buscarTodas, exigir } from "./consultas";

/** Até 24 parcelas: vendas parceladas de até 2 anos atrás ainda podem ter parcela a receber. */
const MESES_PARCELAS = 24;

interface LinhaPagamento {
  id: string;
  valor_centavos: number;
  parcelas: number;
  forma_nome_snapshot: string | null;
  devolucao_id: string | null;
  pedidos: { data: string; status: string } | null;
}

const SELECAO_PAGAMENTO = "id, valor_centavos, parcelas, forma_nome_snapshot, devolucao_id, pedidos!inner(data, status)";

function paraPagamento(l: LinhaPagamento): PagamentoGrafico {
  return {
    dia: diaEmSaoPaulo(new Date(l.pedidos!.data)),
    forma: l.forma_nome_snapshot ?? "Forma removida",
    valorCentavos: Number(l.valor_centavos),
    parcelas: Number(l.parcelas),
    vale: Boolean(l.devolucao_id),
  };
}

/**
 * O que os gráficos precisam além de `carregarAnalise`: pagamentos (formas reais, inclusive pagamento
 * dividido, e parcelas a receber), contas a pagar do mês e dos 3 seguintes, e quais clientes do mês
 * já tinham comprado antes. Três consultas leves, em paralelo.
 */
export async function carregarExtrasGraficos(
  supabase: ClienteSupabase,
  mes: string,
  pedidosDoPainel: readonly PedidoAnalise[],
): Promise<{ pagamentos: PagamentoGrafico[]; contas: ContaGrafico[]; clientesComCompraAntes: Set<string> }> {
  const { de, ate } = limitesDoMes(mes);
  const inicioMes = `${de}T00:00:00-03:00`;
  const fimMes = `${ate}T23:59:59.999-03:00`;
  const inicioParcelas = `${deslocarMes(mes, -MESES_PARCELAS)}-01T00:00:00-03:00`;
  const fimContas = limitesDoMes(deslocarMes(mes, 3)).ate;

  const clientesDoMes = [
    ...new Set(pedidosDoPainel.filter((p) => p.status === "concluido" && !p.devolucao && p.cliente_id && diaEmSaoPaulo(new Date(p.data)).startsWith(mes)).map((p) => p.cliente_id!)),
  ];

  const [doMes, parcelados, contas, antes] = await Promise.all([
    buscarTodas<LinhaPagamento>(
      (a, b) =>
        supabase
          .from("pedido_pagamentos")
          .select(SELECAO_PAGAMENTO)
          .eq("pedidos.status", "concluido")
          .gte("pedidos.data", inicioMes)
          .lte("pedidos.data", fimMes)
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: LinhaPagamento[] | null; error: { message: string; code?: string } | null }>,
      "pagamentos do mês",
    ),
    buscarTodas<LinhaPagamento>(
      (a, b) =>
        supabase
          .from("pedido_pagamentos")
          .select(SELECAO_PAGAMENTO)
          .eq("pedidos.status", "concluido")
          .gt("parcelas", 1)
          .gte("pedidos.data", inicioParcelas)
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: LinhaPagamento[] | null; error: { message: string; code?: string } | null }>,
      "pagamentos parcelados",
    ),
    supabase
      .from("contas_pagar")
      .select("*")
      .gte("vencimento", de)
      .lte("vencimento", fimContas)
      .then((r) => exigir(r, "contas a pagar")),
    clientesDoMes.length
      ? supabase
          .from("pedidos")
          .select("cliente_id")
          .eq("status", "concluido")
          .lt("data", inicioMes)
          .in("cliente_id", clientesDoMes)
          .then((r) => exigir(r, "compras anteriores"))
      : Promise.resolve([] as { cliente_id: string | null }[]),
  ]);

  // Os parcelados do mês aparecem nas duas consultas: entram uma vez só.
  const porId = new Map<string, LinhaPagamento>();
  for (const l of [...doMes, ...parcelados]) if (l.pedidos) porId.set(l.id, l);
  return {
    pagamentos: [...porId.values()].map(paraPagamento),
    contas: contas.map((c) => {
      const n = normalizarConta(c);
      return { vencimento: n.vencimento, valorCentavos: n.valor_centavos, pagoEm: n.pago_em, pagoCentavos: n.pago_centavos };
    }),
    clientesComCompraAntes: new Set(antes.map((p) => p.cliente_id).filter((x): x is string => Boolean(x))),
  };
}
