/**
 * DRE gerencial do mês (aba DRE da planilha), com vendas realizadas (snapshots) e despesas do cadastro.
 *
 *   Receita bruta (preço de tabela × quantidade)
 * − Descontos (itens + pedido)
 * = Receita de vendas
 * − Impostos · − Taxas (pagamento, canal, comissão, taxa fixa) · − CMV (custo gravado na venda)
 * = Margem de contribuição
 * − Despesas fixas do mês, a partir do mês de início de cada uma (cadastro: mensal; anual ÷ 12; trimestral ÷ 3; semanal × 52 ÷ 12)
 * − Outras despesas do mês (cadastro: variáveis recorrentes convertidas para mês + despesas únicas com data no mês)
 * = Resultado do mês
 *
 * As despesas são as do cadastro de hoje (não há histórico), por isso aparecem como "Estimado".
 */
import { ZERO, arredondarCentavos, dec, type Decimal } from "@/lib/financeiro/decimal";
import { converterParaMensal, type Periodicidade } from "@/lib/financeiro/periodicidade";
import { limitesDoMes } from "./periodo";
import { noPeriodo, resumirVendas, type PedidoAnalise, type ResumoVendas } from "./vendas";

export interface DespesaDRE {
  descricao: string;
  valorCentavos: number;
  periodicidade: Periodicidade;
  tipo: "fixa" | "variavel";
  ativa: boolean;
  /** "AAAA-MM-DD". Para despesas únicas, é o dia em que a despesa entra. */
  dataReferencia: string;
  categoria: string | null;
}

export interface DespesasDoMes {
  fixas: number;
  outras: number;
  total: number;
  porCategoria: { categoria: string; centavos: number }[];
}

/** Valor de cada despesa no mês (exato), ou null se não entra. */
function valorNoMes(d: DespesaDRE, mes: string): Decimal | null {
  if (!d.ativa) return null;
  if (d.periodicidade === "unica") return d.dataReferencia.slice(0, 7) === mes ? dec(d.valorCentavos) : null;
  // Recorrente só conta a partir do mês em que começou: meses anteriores não ganham despesa que ainda não existia.
  if (mes < d.dataReferencia.slice(0, 7)) return null;
  return converterParaMensal(d.valorCentavos, d.periodicidade);
}

export function despesasDoMes(despesas: readonly DespesaDRE[], mes: string): DespesasDoMes {
  let fixas = ZERO;
  let outras = ZERO;
  const cat = new Map<string, Decimal>();
  for (const d of despesas) {
    const v = valorNoMes(d, mes);
    if (v === null) continue;
    if (d.tipo === "fixa" && d.periodicidade !== "unica") fixas = fixas.plus(v);
    else outras = outras.plus(v);
    const c = d.categoria ?? "Sem categoria";
    cat.set(c, (cat.get(c) ?? ZERO).plus(v));
  }
  return {
    fixas: arredondarCentavos(fixas),
    outras: arredondarCentavos(outras),
    total: arredondarCentavos(fixas.plus(outras)),
    porCategoria: [...cat.entries()].map(([categoria, v]) => ({ categoria, centavos: arredondarCentavos(v) })).sort((a, b) => b.centavos - a.centavos || a.categoria.localeCompare(b.categoria, "pt-BR")),
  };
}

export interface DRE {
  mes: string;
  vendas: ResumoVendas;
  despesas: DespesasDoMes;
  /** MC − despesas do mês, em centavos. */
  resultado: number;
  resultadoPercentual: number | null;
}

export function montarDRE(pedidos: readonly PedidoAnalise[], despesas: readonly DespesaDRE[], mes: string): DRE {
  const { de, ate } = limitesDoMes(mes);
  const vendas = resumirVendas(noPeriodo(pedidos, de, ate));
  const desp = despesasDoMes(despesas, mes);
  // MC já vem arredondada; despesas também: resultado é a diferença dos dois valores mostrados.
  const resultado = vendas.margemContribuicao - desp.total;
  return { mes, vendas, despesas: desp, resultado, resultadoPercentual: vendas.receita > 0 ? resultado / vendas.receita : null };
}
