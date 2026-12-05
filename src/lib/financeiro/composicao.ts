import { Decimal, ZERO, dec, dividir } from "./decimal";

// ---------------------------------------------------------------
// Custos diretos unitários (CD)
// ---------------------------------------------------------------

export interface CustosDiretosEntrada {
  /** Obrigatório. null/undefined = dado faltando. */
  custoAquisicaoCentavos: number | null | undefined;
  freteRateadoCentavos?: number | null;
  embalagemCentavos?: number | null;
  outrosCustosCentavos?: number | null;
  /**
   * Taxa fixa por venda da forma de pagamento usada na precificação (ex.: R$ 0,40 por transação).
   * Entra em CD como custo por peça vendida (decisão da proprietária, 2026-12-05).
   */
  taxaFixaVendaCentavos?: number | null;
}

/** CD = aquisição + frete rateado + embalagem + outros + taxa fixa por venda. Devolve null se faltar o custo de aquisição. */
export function custosDiretos(c: CustosDiretosEntrada): Decimal | null {
  if (c.custoAquisicaoCentavos === null || c.custoAquisicaoCentavos === undefined) return null;
  return dec(c.custoAquisicaoCentavos)
    .plus(c.freteRateadoCentavos ?? 0)
    .plus(c.embalagemCentavos ?? 0)
    .plus(c.outrosCustosCentavos ?? 0)
    .plus(c.taxaFixaVendaCentavos ?? 0);
}

// ---------------------------------------------------------------
// Despesas variáveis % (DV) com detecção de dupla contagem
// ---------------------------------------------------------------

/**
 * Uma taxa percentual sobre o preço de venda.
 * `chave` identifica o tipo da taxa (ex.: "imposto", "cartao", "marketplace", "comissao").
 * `origem` diz de onde veio (ex.: "configuracoes", "forma_pagamento:Crédito 1x", "canal:Instagram").
 */
export interface Taxa {
  chave: string;
  origem: string;
  percentual: number;
}

export interface Duplicidade {
  chave: string;
  origens: string[];
}

export interface DespesasVariaveisResultado {
  /** Soma das taxas, contando cada chave uma única vez. */
  dv: Decimal;
  /** Taxas efetivamente somadas (primeira ocorrência de cada chave). */
  consideradas: Taxa[];
  /** Chaves cadastradas em mais de um lugar. A partir da 2ª ocorrência, não são somadas. */
  duplicidades: Duplicidade[];
}

/**
 * DV = soma das taxas % sobre o preço, por chave.
 * Uma mesma chave cadastrada em dois lugares é somada uma vez só (vale a primeira) e acusada em `duplicidades`.
 */
export function despesasVariaveis(taxas: readonly Taxa[]): DespesasVariaveisResultado {
  const porChave = new Map<string, Taxa[]>();
  for (const t of taxas) {
    const lista = porChave.get(t.chave) ?? [];
    lista.push(t);
    porChave.set(t.chave, lista);
  }
  let dv = ZERO;
  const consideradas: Taxa[] = [];
  const duplicidades: Duplicidade[] = [];
  for (const [chave, lista] of porChave) {
    const primeira = lista[0]!;
    dv = dv.plus(primeira.percentual);
    consideradas.push(primeira);
    if (lista.length > 1) duplicidades.push({ chave, origens: lista.map((t) => t.origem) });
  }
  return { dv, consideradas, duplicidades };
}

// ---------------------------------------------------------------
// Rateio das despesas fixas
// ---------------------------------------------------------------

export type MetodoRateio = "percentual" | "valor_por_peca";

export interface RateioEntrada {
  metodo: MetodoRateio;
  /** Soma das despesas fixas mensais em centavos (exata). Ver `despesasFixasMensais`. */
  despesasFixasMensaisCentavos: Decimal | number;
  /** Método percentual: faturamento mensal de referência em centavos. */
  faturamentoReferenciaCentavos?: number | null;
  /** Método valor por peça: peças previstas por mês. */
  pecasPrevistasMes?: number | null;
  /**
   * Método valor por peça: valor digitado pela proprietária. Quando informado, substitui o cálculo
   * fixas ÷ peças previstas (o valor é editável).
   */
  valorPorPecaManualCentavos?: number | null;
}

export interface RateioResultado {
  metodo: MetodoRateio;
  /** RF (% sobre o preço). Sempre 0 no método "valor por peça". null = dados insuficientes. */
  rf: Decimal | null;
  /** Valor fixo por peça em centavos (exato), que entra em CD. Sempre 0 no método percentual. null = dados insuficientes. */
  valorPorPecaCentavos: Decimal | null;
  /** true quando o valor por peça foi digitado (não calculado). */
  manual?: boolean;
}

/**
 * Os dois métodos são exclusivos (sem dupla contagem):
 * - percentual: RF = fixas ÷ faturamento; valor por peça = 0.
 * - valor_por_peca: valor = fixas ÷ peças previstas (entra em CD); RF = 0.
 */
export function rateioFixo(e: RateioEntrada): RateioResultado {
  const fixas = dec(e.despesasFixasMensaisCentavos);
  if (e.metodo === "valor_por_peca" && e.valorPorPecaManualCentavos !== null && e.valorPorPecaManualCentavos !== undefined) {
    return { metodo: "valor_por_peca", rf: ZERO, valorPorPecaCentavos: dec(e.valorPorPecaManualCentavos), manual: true };
  }
  // Sem despesas fixas não há o que ratear, mesmo sem faturamento ou peças informados.
  if (fixas.isZero()) return { metodo: e.metodo, rf: ZERO, valorPorPecaCentavos: ZERO };
  if (e.metodo === "percentual") {
    const fat = e.faturamentoReferenciaCentavos;
    const rf = fat === null || fat === undefined ? null : dividir(fixas, dec(fat));
    return { metodo: "percentual", rf, valorPorPecaCentavos: ZERO };
  }
  const pecas = e.pecasPrevistasMes;
  const valor = pecas === null || pecas === undefined ? null : dividir(fixas, dec(pecas));
  return { metodo: "valor_por_peca", rf: ZERO, valorPorPecaCentavos: valor };
}
