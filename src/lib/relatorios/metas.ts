/**
 * Meta e ponto de equilíbrio do mês.
 *   PE (R$)        = despesas do mês ÷ MC% (docs/FORMULAS.md)
 *   projeção       = receita até hoje ÷ dias decorridos × dias do mês (mês corrente); mês fechado = receita real
 *   ritmo por dia  = quanto falta para a meta ÷ dias que faltam (contando hoje)
 */
import { pontoEquilibrio } from "@/lib/financeiro/vendas";
import { diasNoMes } from "./periodo";

export interface ProgressoMes {
  diasNoMes: number;
  diasDecorridos: number;
  projecaoCentavos: number;
  pontoEquilibrioCentavos: number | null;
  /** Receita ÷ PE (0 a ∞); null sem PE. */
  progressoPE: number | null;
  faltaPECentavos: number | null;
  metaCentavos: number | null;
  progressoMeta: number | null;
  faltaMetaCentavos: number | null;
  ritmoMetaDiaCentavos: number | null;
}

export function progressoDoMes(e: {
  mes: string;
  hoje: string;
  receitaCentavos: number;
  despesasMesCentavos: number;
  /** MC% usada no PE (realizada do mês ou estimada do cadastro). */
  mcPercentual: number | null;
  metaCentavos: number | null;
}): ProgressoMes {
  const total = diasNoMes(e.mes);
  const mesHoje = e.hoje.slice(0, 7);
  const atual = e.mes === mesHoje;
  const decorridos = e.mes < mesHoje ? total : e.mes > mesHoje ? 0 : +e.hoje.slice(8, 10);
  // Dias que ainda dá para vender, contando hoje.
  const restantes = atual ? total - decorridos + 1 : e.mes > mesHoje ? total : 0;
  const projecao = decorridos >= total ? e.receitaCentavos : decorridos > 0 ? Math.round((e.receitaCentavos / decorridos) * total) : 0;
  const pe = e.mcPercentual !== null && e.mcPercentual > 0 ? pontoEquilibrio(e.despesasMesCentavos, e.mcPercentual).centavos : null;
  const meta = e.metaCentavos !== null && e.metaCentavos > 0 ? e.metaCentavos : null;
  const faltaMeta = meta === null ? null : Math.max(0, meta - e.receitaCentavos);
  return {
    diasNoMes: total,
    diasDecorridos: decorridos,
    projecaoCentavos: projecao,
    pontoEquilibrioCentavos: pe,
    progressoPE: pe ? e.receitaCentavos / pe : pe === 0 ? 1 : null,
    faltaPECentavos: pe === null ? null : Math.max(0, pe - e.receitaCentavos),
    metaCentavos: meta,
    progressoMeta: meta ? e.receitaCentavos / meta : null,
    faltaMetaCentavos: faltaMeta,
    ritmoMetaDiaCentavos: faltaMeta === null || restantes <= 0 ? null : Math.ceil(faltaMeta / restantes),
  };
}
