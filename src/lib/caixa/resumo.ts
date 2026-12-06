/**
 * Fechamento de caixa do dia. Puro: recebe os pagamentos e devoluções do dia e devolve os totais.
 *
 * Por forma: entrou (pagamentos de vendas concluídas) − saiu (reembolsos de devoluções) = líquido.
 * Vale-troca não é dinheiro novo: aparece separado e não entra no total recebido.
 * Dinheiro esperado na gaveta = troco inicial + dinheiro recebido − dinheiro devolvido − retiradas.
 * Diferença = contado − esperado (positiva: sobrou; negativa: faltou).
 */
import { normalizarBusca } from "@/lib/texto";

export interface PagamentoDoDia {
  forma: string;
  valorCentavos: number;
  /** Pagamento com vale-troca (crédito de devolução). */
  vale?: boolean;
}

export interface ReembolsoDoDia {
  forma: string;
  valorCentavos: number;
}

export interface LinhaForma {
  forma: string;
  entrouCentavos: number;
  saiuCentavos: number;
  liquidoCentavos: number;
  dinheiro: boolean;
}

export interface ResumoCaixa {
  formas: LinhaForma[];
  recebidoCentavos: number;
  devolvidoCentavos: number;
  valeUsadoCentavos: number;
  vendas: number;
  dinheiroRecebidoCentavos: number;
  dinheiroDevolvidoCentavos: number;
  esperadoDinheiroCentavos: number;
}

export const ehFormaDinheiro = (nome: string) => normalizarBusca(nome).includes("dinheiro");

export function resumirCaixa(entrada: { pagamentos: readonly PagamentoDoDia[]; reembolsos: readonly ReembolsoDoDia[]; vendas: number; aberturaCentavos: number; retiradasCentavos: number }): ResumoCaixa {
  const mapa = new Map<string, LinhaForma>();
  const linha = (forma: string) => {
    const l = mapa.get(forma) ?? { forma, entrouCentavos: 0, saiuCentavos: 0, liquidoCentavos: 0, dinheiro: ehFormaDinheiro(forma) };
    mapa.set(forma, l);
    return l;
  };
  let valeUsadoCentavos = 0;
  for (const p of entrada.pagamentos) {
    if (p.vale) {
      valeUsadoCentavos += p.valorCentavos;
      continue;
    }
    linha(p.forma).entrouCentavos += p.valorCentavos;
  }
  for (const r of entrada.reembolsos) linha(r.forma).saiuCentavos += r.valorCentavos;
  const formas = [...mapa.values()].map((l) => ({ ...l, liquidoCentavos: l.entrouCentavos - l.saiuCentavos })).sort((a, b) => b.entrouCentavos - a.entrouCentavos || a.forma.localeCompare(b.forma, "pt-BR"));
  const soma = (f: (l: LinhaForma) => number, so?: (l: LinhaForma) => boolean) => formas.filter((l) => !so || so(l)).reduce((t, l) => t + f(l), 0);
  const dinheiroRecebidoCentavos = soma((l) => l.entrouCentavos, (l) => l.dinheiro);
  const dinheiroDevolvidoCentavos = soma((l) => l.saiuCentavos, (l) => l.dinheiro);
  return {
    formas,
    recebidoCentavos: soma((l) => l.entrouCentavos),
    devolvidoCentavos: soma((l) => l.saiuCentavos),
    valeUsadoCentavos,
    vendas: entrada.vendas,
    dinheiroRecebidoCentavos,
    dinheiroDevolvidoCentavos,
    esperadoDinheiroCentavos: entrada.aberturaCentavos + dinheiroRecebidoCentavos - dinheiroDevolvidoCentavos - entrada.retiradasCentavos,
  };
}
