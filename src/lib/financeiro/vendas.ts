import { Decimal, ZERO, arredondarCentavos, dec, dividir } from "./decimal";

// ---------------------------------------------------------------
// Ponto de equilíbrio
// ---------------------------------------------------------------

export interface VendaParaMix {
  receitaCentavos: Decimal | number;
  margemContribuicaoCentavos: Decimal | number;
}

/** MC% média ponderada pelas vendas = Σ MC ÷ Σ receita. null se não houver receita. */
export function margemContribuicaoPonderada(vendas: readonly VendaParaMix[]): Decimal | null {
  let receita = ZERO;
  let mc = ZERO;
  for (const v of vendas) {
    receita = receita.plus(v.receitaCentavos);
    mc = mc.plus(v.margemContribuicaoCentavos);
  }
  return dividir(mc, receita);
}

export interface PontoEquilibrioResultado {
  /** Faturamento mensal necessário em centavos (arredondado). null = MC% <= 0 ou ausente. */
  centavos: number | null;
  exato: Decimal | null;
}

/** Ponto de equilíbrio (R$/mês) = despesas fixas mensais ÷ MC% média ponderada. */
export function pontoEquilibrio(
  despesasFixasMensaisCentavos: Decimal | number,
  mcPercentual: Decimal | number | null,
): PontoEquilibrioResultado {
  const exato = mcPercentual === null ? null : dividir(dec(despesasFixasMensaisCentavos), dec(mcPercentual));
  return { exato, centavos: exato === null ? null : arredondarCentavos(exato) };
}

// ---------------------------------------------------------------
// Vendas realizadas (itens de pedido com snapshot)
// ---------------------------------------------------------------

export interface ItemPedidoEntrada {
  quantidade: number;
  precoUnitarioCentavos: number;
  descontoCentavos?: number;
  /** CD gravado no momento da venda. */
  custoUnitarioSnapshotCentavos: number;
  /** DV gravado no momento da venda (imposto + pagamento + canal + comissão). */
  dvSnapshot: Decimal | number;
  /** RF gravado no momento da venda. */
  rfSnapshot: Decimal | number;
}

export interface ItemPedidoExato {
  receita: Decimal;
  cmv: Decimal;
  variaveis: Decimal;
  margemContribuicao: Decimal;
  rateioFixo: Decimal;
}

export interface ItemPedidoResultado {
  centavos: {
    receita: number;
    cmv: number;
    variaveis: number;
    margemContribuicao: number;
    rateioFixo: number;
  };
  exato: ItemPedidoExato;
}

/**
 * Receita = qtd × preço − desconto · CMV = qtd × custo snapshot · Variáveis = receita × DV
 * MC = receita − CMV − variáveis · Rateio = receita × RF
 */
export function calcularItemPedido(i: ItemPedidoEntrada): ItemPedidoResultado {
  const receita = dec(i.quantidade).mul(i.precoUnitarioCentavos).minus(i.descontoCentavos ?? 0);
  const cmv = dec(i.quantidade).mul(i.custoUnitarioSnapshotCentavos);
  const variaveis = receita.mul(i.dvSnapshot);
  const margemContribuicao = receita.minus(cmv).minus(variaveis);
  const rateioFixo = receita.mul(i.rfSnapshot);
  const exato = { receita, cmv, variaveis, margemContribuicao, rateioFixo };
  return {
    exato,
    centavos: {
      receita: arredondarCentavos(receita),
      cmv: arredondarCentavos(cmv),
      variaveis: arredondarCentavos(variaveis),
      margemContribuicao: arredondarCentavos(margemContribuicao),
      rateioFixo: arredondarCentavos(rateioFixo),
    },
  };
}

export interface PedidoResultado {
  centavos: {
    receita: number;
    cmv: number;
    variaveis: number;
    margemContribuicao: number;
    rateioFixo: number;
    /** Σ MC − Σ (receita × RF). */
    resultadoEstimado: number;
  };
  itens: ItemPedidoResultado[];
}

/** Soma os itens com valores exatos e arredonda só no total. */
export function calcularPedido(itens: readonly ItemPedidoEntrada[]): PedidoResultado {
  const calculados = itens.map(calcularItemPedido);
  const soma = (campo: keyof ItemPedidoExato) => calculados.reduce((t, c) => t.plus(c.exato[campo]), ZERO);
  const mc = soma("margemContribuicao");
  const rateio = soma("rateioFixo");
  return {
    itens: calculados,
    centavos: {
      receita: arredondarCentavos(soma("receita")),
      cmv: arredondarCentavos(soma("cmv")),
      variaveis: arredondarCentavos(soma("variaveis")),
      margemContribuicao: arredondarCentavos(mc),
      rateioFixo: arredondarCentavos(rateio),
      resultadoEstimado: arredondarCentavos(mc.minus(rateio)),
    },
  };
}
