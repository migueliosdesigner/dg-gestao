/**
 * Sugestão de promoção para peça parada: o maior desconto que ainda não dá prejuízo.
 *   desconto = 1 − preço mínimo ÷ preço praticado, arredondado PARA BAIXO em pontos inteiros (5,9% → 5%),
 * para a promoção nunca passar do mínimo. Null se não há preço, mínimo, ou se já está no mínimo/abaixo.
 * Preço mínimo = custos diretos ÷ (1 − taxas − rateio) (docs/FORMULAS.md): lucro zero, sem margem.
 */
export function descontoSemPrejuizo(precoCentavos: number | null, precoMinimoCentavos: number | null): { percentual: number; precoCentavos: number } | null {
  if (precoCentavos === null || precoMinimoCentavos === null || precoCentavos <= 0 || precoMinimoCentavos <= 0) return null;
  // Em centavos inteiros: pontos = ⌊(P − mínimo) × 100 ÷ P⌋, sem erro de ponto flutuante.
  const pontos = Math.floor(((precoCentavos - precoMinimoCentavos) * 100) / precoCentavos);
  if (pontos < 1) return null;
  // Preço com desconto arredondado para cima (nunca abaixo do que o percentual permite).
  return { percentual: pontos / 100, precoCentavos: Math.ceil((precoCentavos * (100 - pontos)) / 100) };
}
