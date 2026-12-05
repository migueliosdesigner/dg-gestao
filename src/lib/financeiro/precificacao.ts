import { Decimal, UM, arredondarCentavos, dec, dividir } from "./decimal";
import { custosDiretos, type CustosDiretosEntrada } from "./composicao";
import { TOLERANCIA_PADRAO, statusRentabilidade, type StatusRentabilidade } from "./status";

export interface PrecificacaoEntrada {
  custos: CustosDiretosEntrada;
  /** DV em decimal (0,095 = 9,5%). Ver `despesasVariaveis`. */
  dv: Decimal | number;
  /** RF em decimal. null = dados insuficientes (ex.: faturamento de referência não informado). */
  rf: Decimal | number | null;
  /**
   * Método "valor por peça": parcela das despesas fixas por peça, em centavos, que entra em CD.
   * No método percentual é 0 (padrão). Exclusivo com `rf` (ver `rateioFixo`).
   */
  valorFixoPorPecaCentavos?: Decimal | number | null;
  /** Margem desejada M em decimal (do produto ou padrão da loja). */
  margemDesejada: number;
  /** Preço praticado P em centavos. null = ainda sem preço. */
  precoPraticadoCentavos: number | null | undefined;
  /** Faixa de tolerância T em decimal. Padrão 0,05 (5 p.p.). */
  toleranciaMargem?: number;
}

export interface PrecificacaoExato {
  cd: Decimal | null;
  dv: Decimal;
  rf: Decimal | null;
  m: Decimal;
  p: Decimal | null;
  precoSugerido: Decimal | null;
  precoMinimo: Decimal | null;
  pisoContribuicao: Decimal | null;
  markupMultiplicador: Decimal | null;
  markupPercentual: Decimal | null;
  despesasVariaveis: Decimal | null;
  margemContribuicao: Decimal | null;
  margemContribuicaoPercentual: Decimal | null;
  rateioFixo: Decimal | null;
  lucroEstimado: Decimal | null;
  margemLucro: Decimal | null;
  custoMaximoAquisicao: Decimal | null;
  descontoMaximo: Decimal | null;
}

export interface PrecificacaoResultado {
  status: StatusRentabilidade;
  /** Por que o status é "dados_insuficientes" (vazio nos outros casos). */
  motivos: string[];
  /** Valores em centavos inteiros, arredondados meio para cima a partir do valor exato. */
  centavos: {
    custosDiretos: number | null;
    precoSugerido: number | null;
    precoMinimo: number | null;
    pisoContribuicao: number | null;
    despesasVariaveis: number | null;
    margemContribuicao: number | null;
    rateioFixo: number | null;
    lucroEstimado: number | null;
    custoMaximoAquisicao: number | null;
  };
  /** Razões em decimal (0,1838 = 18,38%), sem arredondamento. Formate só na tela. */
  razoes: {
    markupMultiplicador: number | null;
    markupPercentual: number | null;
    margemContribuicao: number | null;
    margemLucro: number | null;
    /** Negativo = o preço praticado já está abaixo do sugerido. */
    descontoMaximo: number | null;
  };
  /** Valores exatos para encadear cálculos (ponto de equilíbrio, simuladores). */
  exato: PrecificacaoExato;
}

const paraCentavos = (v: Decimal | null) => (v === null ? null : arredondarCentavos(v));
const paraNumero = (v: Decimal | null) => (v === null ? null : v.toNumber());

/** Calcula todas as fórmulas de `docs/FORMULAS.md` para uma peça. */
export function calcularPrecificacao(e: PrecificacaoEntrada): PrecificacaoResultado {
  const motivos: string[] = [];

  const cdBase = custosDiretos(e.custos);
  if (cdBase === null) motivos.push("Custo de aquisição não informado.");

  const valorPorPeca = e.valorFixoPorPecaCentavos === undefined ? dec(0) : e.valorFixoPorPecaCentavos === null ? null : dec(e.valorFixoPorPecaCentavos);
  if (valorPorPeca === null) motivos.push("Rateio por peça sem peças previstas no mês.");

  const cd = cdBase === null || valorPorPeca === null ? null : cdBase.plus(valorPorPeca);
  const dv = dec(e.dv);
  const rf = e.rf === null ? null : dec(e.rf);
  if (rf === null) motivos.push("Faturamento de referência não informado: não dá para calcular o rateio das despesas fixas.");
  const m = dec(e.margemDesejada);

  const precoInformado = e.precoPraticadoCentavos !== null && e.precoPraticadoCentavos !== undefined;
  const p = precoInformado ? dec(e.precoPraticadoCentavos as number) : null;
  if (!precoInformado) motivos.push("Preço praticado não informado.");
  else if (p!.lte(0)) motivos.push("Preço praticado precisa ser maior que zero.");
  const pValido = p !== null && p.gt(0) ? p : null;

  // Denominadores
  const denSugerido = rf === null ? null : UM.minus(dv).minus(rf).minus(m);
  const denMinimo = rf === null ? null : UM.minus(dv).minus(rf);
  const denPiso = UM.minus(dv);
  if (denSugerido !== null && denSugerido.lte(0)) motivos.push("Taxas + rateio + margem somam 100% ou mais: não existe preço sugerido.");
  if (denMinimo !== null && denMinimo.lte(0)) motivos.push("Taxas + rateio somam 100% ou mais: não existe preço mínimo.");
  if (denPiso.lte(0)) motivos.push("Taxas variáveis somam 100% ou mais.");
  if (cd !== null && cd.lte(0)) motivos.push("Custos diretos precisam ser maiores que zero.");

  const precoSugerido = cd === null ? null : dividir(cd, denSugerido);
  const precoMinimo = cd === null ? null : dividir(cd, denMinimo);
  const pisoContribuicao = cd === null ? null : dividir(cd, denPiso);

  const markupMultiplicador = pValido === null || cd === null ? null : dividir(pValido, cd);
  const markupPercentual = markupMultiplicador === null ? null : markupMultiplicador.minus(1);

  const despesasVariaveisValor = pValido === null ? null : pValido.mul(dv);
  const margemContribuicao = pValido === null || cd === null ? null : pValido.minus(cd).minus(despesasVariaveisValor!);
  const margemContribuicaoPercentual = margemContribuicao === null ? null : dividir(margemContribuicao, pValido);
  const rateioFixoValor = pValido === null || rf === null ? null : pValido.mul(rf);
  const lucroEstimado = margemContribuicao === null || rateioFixoValor === null ? null : margemContribuicao.minus(rateioFixoValor);
  const margemLucro = lucroEstimado === null ? null : dividir(lucroEstimado, pValido);

  // Custo máximo = P × (1 − DV − RF − M) − (CD − custo de aquisição)
  const outrosDiretos = cd === null ? null : cd.minus(e.custos.custoAquisicaoCentavos as number);
  const custoMaximoAquisicao =
    pValido === null || denSugerido === null || denSugerido.lte(0) || outrosDiretos === null
      ? null
      : pValido.mul(denSugerido).minus(outrosDiretos);

  const descontoMaximo = precoSugerido === null || pValido === null ? null : UM.minus(precoSugerido.div(pValido));

  const insuficiente = motivos.length > 0;
  const status = statusRentabilidade({
    insuficiente,
    lucroEstimado,
    margemLucro,
    margemDesejada: m,
    tolerancia: dec(e.toleranciaMargem ?? TOLERANCIA_PADRAO),
  });

  const exato: PrecificacaoExato = {
    cd,
    dv,
    rf,
    m,
    p,
    precoSugerido,
    precoMinimo,
    pisoContribuicao,
    markupMultiplicador,
    markupPercentual,
    despesasVariaveis: despesasVariaveisValor,
    margemContribuicao,
    margemContribuicaoPercentual,
    rateioFixo: rateioFixoValor,
    lucroEstimado,
    margemLucro,
    custoMaximoAquisicao,
    descontoMaximo,
  };

  return {
    status,
    motivos,
    centavos: {
      custosDiretos: paraCentavos(cd),
      precoSugerido: paraCentavos(precoSugerido),
      precoMinimo: paraCentavos(precoMinimo),
      pisoContribuicao: paraCentavos(pisoContribuicao),
      despesasVariaveis: paraCentavos(despesasVariaveisValor),
      margemContribuicao: paraCentavos(margemContribuicao),
      rateioFixo: paraCentavos(rateioFixoValor),
      lucroEstimado: paraCentavos(lucroEstimado),
      custoMaximoAquisicao: paraCentavos(custoMaximoAquisicao),
    },
    razoes: {
      markupMultiplicador: paraNumero(markupMultiplicador),
      markupPercentual: paraNumero(markupPercentual),
      margemContribuicao: paraNumero(margemContribuicaoPercentual),
      margemLucro: paraNumero(margemLucro),
      descontoMaximo: paraNumero(descontoMaximo),
    },
    exato,
  };
}
