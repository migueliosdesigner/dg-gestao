export interface TextoExplicacao {
  oQueE: string;
  calculo: string;
  melhorar?: string;
}

/** Textos de "o que é / como calcula / como melhorar" das métricas (mesmas fórmulas de docs/FORMULAS.md). */
export const EXPLICACOES = {
  faturamento: {
    oQueE: "Quanto entrou de vendas concluídas no mês, já tirando os descontos.",
    calculo: "Soma de quantidade × preço de cada peça vendida, menos descontos por peça e do pedido e menos as devoluções do mês. Pedidos cancelados não contam.",
    melhorar: "Vender mais peças por pedido (combinações, provador), trazer clientes de volta e evitar descontos que não são necessários.",
  },
  margemContribuicao: {
    oQueE: "O que sobra das vendas para pagar as despesas fixas e dar lucro.",
    calculo: "Receita − impostos − taxas (maquininha, canal, comissão) − custo das peças vendidas, com os valores gravados no momento de cada venda.",
    melhorar: "Comprar melhor, usar meios de pagamento com taxa menor e revisar peças vendidas abaixo da margem.",
  },
  resultado: {
    oQueE: "O lucro (ou prejuízo) do mês depois de pagar todas as despesas.",
    calculo: "Margem de contribuição realizada − despesas do mês do cadastro (fixas convertidas para mês + despesas únicas com data no mês).",
    melhorar: "Aumentar a margem de contribuição ou reduzir despesas fixas. Veja o ponto de equilíbrio para saber quanto precisa vender.",
  },
  ticketMedio: {
    oQueE: "Quanto cada cliente gasta, em média, por compra.",
    calculo: "Faturamento do mês ÷ número de pedidos concluídos.",
    melhorar: "Sugerir uma segunda peça, montar looks completos e oferecer brinde a partir de um valor.",
  },
  vendas: {
    oQueE: "Quantas vendas (pedidos) foram concluídas no mês.",
    calculo: "Conta os pedidos concluídos. Cancelados não contam; trocas e devoluções mexem só nos valores, não no número de vendas.",
  },
  pecas: {
    oQueE: "Quantas peças saíram nas vendas do mês.",
    calculo: "Soma das quantidades dos pedidos concluídos.",
  },
  pontoEquilibrio: {
    oQueE: "Quanto precisa vender no mês para não ter prejuízo (lucro zero).",
    calculo: "Despesas do mês ÷ margem de contribuição em %. Usa a margem realizada no mês; sem vendas no mês, a dos 3 meses anteriores.",
    melhorar: "Cada ponto de margem a mais e cada real a menos de despesa fixa baixam o ponto de equilíbrio.",
  },
  meta: {
    oQueE: "O faturamento que você definiu como objetivo do mês.",
    calculo: "Projeção = faturamento até hoje ÷ dias corridos × dias do mês. Ritmo = quanto falta ÷ dias que faltam (contando hoje).",
  },
  giro: {
    oQueE: "Quantas vezes o estoque de uma peça \"virou\" venda no período.",
    calculo: "Peças vendidas ÷ estoque médio, com estoque médio = (estoque do início do período + estoque de hoje) ÷ 2. Cobertura = estoque de hoje ÷ vendas por dia.",
    melhorar: "Peças paradas há muito tempo prendem dinheiro: pense em vitrine, combinação com peças que vendem, ou promoção.",
  },
  curvaABC: {
    oQueE: "Separa as peças pelo peso no faturamento (ou no lucro): poucas peças fazem a maior parte do resultado.",
    calculo: "Ordena da maior para a menor e soma o % acumulado: até 80% é A, até 95% é B, o resto é C. A primeira é sempre A.",
    melhorar: "Nunca deixe faltar peça A; revise preço e reposição das C.",
  },
} satisfies Record<string, TextoExplicacao>;
