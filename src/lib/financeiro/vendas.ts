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
  /** Método "valor por peça": parcela das despesas fixas por unidade, gravada na venda. Padrão 0. */
  fixoPorPecaSnapshotCentavos?: number;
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
 * MC = receita − CMV − variáveis · Rateio = receita × RF + qtd × valor fixo por peça
 */
export function calcularItemPedido(i: ItemPedidoEntrada): ItemPedidoResultado {
  const receita = dec(i.quantidade).mul(i.precoUnitarioCentavos).minus(i.descontoCentavos ?? 0);
  const cmv = dec(i.quantidade).mul(i.custoUnitarioSnapshotCentavos);
  const variaveis = receita.mul(i.dvSnapshot);
  const margemContribuicao = receita.minus(cmv).minus(variaveis);
  const rateioFixo = receita.mul(i.rfSnapshot).plus(dec(i.quantidade).mul(i.fixoPorPecaSnapshotCentavos ?? 0));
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
    /** Σ MC − Σ rateio. */
    resultadoEstimado: number;
  };
  itens: ItemPedidoResultado[];
}

export interface PedidoOpcoes {
  /** Desconto no total do pedido (além dos descontos por item). Reduz receita, variáveis e rateio %. */
  descontoPedidoCentavos?: number;
  /** Taxa fixa da forma de pagamento, cobrada uma vez por pedido. Entra como custo variável. */
  taxaFixaPagamentoCentavos?: number;
}

/**
 * Soma os itens com valores exatos e arredonda só no total.
 * DV e RF são do pedido (snapshot único), então o desconto do pedido usa os do primeiro item.
 */
export function calcularPedido(itens: readonly ItemPedidoEntrada[], opcoes: PedidoOpcoes = {}): PedidoResultado {
  const calculados = itens.map(calcularItemPedido);
  const soma = (campo: keyof ItemPedidoExato) => calculados.reduce((t, c) => t.plus(c.exato[campo]), ZERO);
  const descontoPedido = dec(opcoes.descontoPedidoCentavos ?? 0);
  const dv = itens[0] ? dec(itens[0].dvSnapshot) : ZERO;
  const rf = itens[0] ? dec(itens[0].rfSnapshot) : ZERO;
  const taxaFixa = itens.length > 0 ? dec(opcoes.taxaFixaPagamentoCentavos ?? 0) : ZERO;

  const receita = soma("receita").minus(descontoPedido);
  const variaveis = soma("variaveis").minus(descontoPedido.mul(dv)).plus(taxaFixa);
  const cmv = soma("cmv");
  const mc = receita.minus(cmv).minus(variaveis);
  const rateio = soma("rateioFixo").minus(descontoPedido.mul(rf));
  return {
    itens: calculados,
    centavos: {
      receita: arredondarCentavos(receita),
      cmv: arredondarCentavos(cmv),
      variaveis: arredondarCentavos(variaveis),
      margemContribuicao: arredondarCentavos(mc),
      rateioFixo: arredondarCentavos(rateio),
      resultadoEstimado: arredondarCentavos(mc.minus(rateio)),
    },
  };
}
