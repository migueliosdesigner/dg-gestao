/**
 * Simuladores: as mesmas fórmulas da precificação (docs/FORMULAS.md) com valores trocados.
 * Puro e só leitura: nada daqui grava no banco.
 */
import { UM, arredondarCentavos, dec } from "@/lib/financeiro/decimal";
import {
  montarContextoLoja,
  precificarProduto,
  type ContextoLoja,
  type ContextoLojaEntrada,
  type ProdutoParaPrecificar,
} from "@/lib/financeiro/contexto";
import { calcularPrecificacao, type PrecificacaoResultado } from "@/lib/financeiro/precificacao";
import type { StatusRentabilidade } from "@/lib/financeiro/status";

/** Custos e preço de uma peça, editáveis no simulador. */
export interface PecaSimulada {
  custoCompraCentavos: number | null;
  freteCentavos: number;
  embalagemCentavos: number;
  outrosCentavos: number;
  precoCentavos: number | null;
  margemDesejada: number;
}

/** O que vem da loja: taxas (DV), rateio (RF ou valor por peça) e taxa fixa por venda. */
export interface ParametrosSimulacao {
  dv: number;
  rf: number | null;
  valorPorPecaCentavos: number | null;
  taxaFixaVendaCentavos: number;
  tolerancia: number;
}

export function parametrosDoContexto(ctx: ContextoLoja): ParametrosSimulacao {
  return {
    dv: ctx.dv.toNumber(),
    rf: ctx.rateio.rf === null ? null : ctx.rateio.rf.toNumber(),
    valorPorPecaCentavos: ctx.rateio.valorPorPecaCentavos === null ? null : ctx.rateio.valorPorPecaCentavos.toNumber(),
    taxaFixaVendaCentavos: ctx.taxaFixaVendaCentavos,
    tolerancia: ctx.configuracao.toleranciaMargem,
  };
}

export function simularPeca(p: PecaSimulada, s: ParametrosSimulacao): PrecificacaoResultado {
  return calcularPrecificacao({
    custos: {
      custoAquisicaoCentavos: p.custoCompraCentavos,
      freteRateadoCentavos: p.freteCentavos,
      embalagemCentavos: p.embalagemCentavos,
      outrosCustosCentavos: p.outrosCentavos,
      taxaFixaVendaCentavos: s.taxaFixaVendaCentavos,
    },
    dv: s.dv,
    rf: s.rf,
    valorFixoPorPecaCentavos: s.valorPorPecaCentavos,
    margemDesejada: p.margemDesejada,
    precoPraticadoCentavos: p.precoCentavos,
    toleranciaMargem: s.tolerancia,
  });
}

/** Preço depois de um desconto percentual, arredondado para centavos (meio para cima). */
export const precoComDesconto = (precoCentavos: number, desconto: number) => arredondarCentavos(dec(precoCentavos).mul(UM.minus(desconto)));

export interface SimulacaoDesconto {
  precoFinalCentavos: number;
  comDesconto: PrecificacaoResultado;
  /** Maior desconto que ainda mantém a margem desejada (1 − sugerido ÷ P). */
  descontoMaximoMargem: number | null;
  /** Maior desconto sem prejuízo (1 − mínimo ÷ P). */
  descontoMaximoSemPrejuizo: number | null;
}

export function simularDesconto(p: PecaSimulada, s: ParametrosSimulacao, desconto: number): SimulacaoDesconto | null {
  if (p.precoCentavos === null || p.precoCentavos <= 0) return null;
  const base = simularPeca(p, s);
  const precoFinal = precoComDesconto(p.precoCentavos, desconto);
  const min = base.exato.precoMinimo;
  return {
    precoFinalCentavos: precoFinal,
    comDesconto: simularPeca({ ...p, precoCentavos: precoFinal }, s),
    descontoMaximoMargem: base.razoes.descontoMaximo,
    descontoMaximoSemPrejuizo: min === null ? null : UM.minus(min.div(p.precoCentavos)).toNumber(),
  };
}

export interface SimulacaoCusto {
  antes: PrecificacaoResultado;
  depois: PrecificacaoResultado;
  /** Lucro por peça no preço atual: depois − antes (centavos). */
  variacaoLucroCentavos: number | null;
}

/** Novo custo de compra mantendo o preço praticado. */
export function simularCusto(p: PecaSimulada, s: ParametrosSimulacao, novoCustoCompraCentavos: number): SimulacaoCusto {
  const antes = simularPeca(p, s);
  const depois = simularPeca({ ...p, custoCompraCentavos: novoCustoCompraCentavos }, s);
  const a = antes.centavos.lucroEstimado;
  const d = depois.centavos.lucroEstimado;
  return { antes, depois, variacaoLucroCentavos: a === null || d === null ? null : d - a };
}

// ---------------------------------------------------------------
// Meios de pagamento e canais
// ---------------------------------------------------------------

export interface MeioPagamento {
  nome: string;
  taxaPercentual: number;
  taxaFixaCentavos: number;
}

export interface CanalSimulado {
  nome: string;
  taxaPercentual: number;
  comissaoPercentual: number;
}

export interface LinhaMeio {
  forma: string;
  canal: string;
  /** Taxas em R$ (pagamento + canal + comissão + taxa fixa), sem imposto. */
  taxasCentavos: number;
  /** O que entra no caixa: preço − taxas. */
  liquidoCentavos: number;
  lucroCentavos: number | null;
  margemLucro: number | null;
  status: StatusRentabilidade;
}

/** Mesma peça e preço em cada combinação de forma de pagamento e canal (a taxa fixa da forma entra em CD). */
export function compararMeios(
  p: PecaSimulada,
  s: Omit<ParametrosSimulacao, "dv" | "taxaFixaVendaCentavos"> & { aliquotaImposto: number },
  formas: readonly MeioPagamento[],
  canais: readonly CanalSimulado[],
): LinhaMeio[] {
  const listaCanais = canais.length ? canais : [{ nome: "—", taxaPercentual: 0, comissaoPercentual: 0 }];
  const linhas: LinhaMeio[] = [];
  for (const f of formas) {
    for (const c of listaCanais) {
      const pctTaxas = dec(f.taxaPercentual).plus(c.taxaPercentual).plus(c.comissaoPercentual);
      const r = simularPeca(p, { ...s, dv: pctTaxas.plus(s.aliquotaImposto).toNumber(), taxaFixaVendaCentavos: f.taxaFixaCentavos });
      const preco = p.precoCentavos ?? 0;
      const taxas = arredondarCentavos(dec(preco).mul(pctTaxas).plus(f.taxaFixaCentavos));
      linhas.push({
        forma: f.nome,
        canal: c.nome,
        taxasCentavos: taxas,
        liquidoCentavos: preco - taxas,
        lucroCentavos: r.centavos.lucroEstimado,
        margemLucro: r.razoes.margemLucro,
        status: r.status,
      });
    }
  }
  return linhas.sort((a, b) => (b.lucroCentavos ?? -Infinity) - (a.lucroCentavos ?? -Infinity));
}

// ---------------------------------------------------------------
// Mudança na loja inteira (taxas, despesas fixas, faturamento, margem padrão)
// ---------------------------------------------------------------

export interface AlteracaoLoja {
  /** Nova alíquota de imposto sobre a venda (decimal). */
  aliquotaImposto?: number;
  /** Pontos percentuais somados às taxas variáveis (ex.: 0,01 = +1 p.p. na maquininha). */
  taxaExtra?: number;
  /** Novo total mensal de despesas fixas (centavos). */
  despesasFixasMensaisCentavos?: number;
  faturamentoReferenciaCentavos?: number;
  margemPadrao?: number;
}

export interface ProdutoSimulado extends ProdutoParaPrecificar {
  id: string;
  nome: string;
  sku: string;
}

export interface LinhaImpacto {
  id: string;
  nome: string;
  sku: string;
  antes: PrecificacaoResultado;
  depois: PrecificacaoResultado;
}

export interface ImpactoLoja {
  contextoDepois: ContextoLoja;
  linhas: LinhaImpacto[];
  contagem: Record<StatusRentabilidade, { antes: number; depois: number }>;
  /** Soma do lucro estimado por peça (uma de cada), antes e depois. */
  lucroTotalAntes: number;
  lucroTotalDepois: number;
  /** Produtos que estavam dentro/acima da margem e caem para abaixo ou prejuízo. */
  pioram: number;
}

export function contextoAlterado(base: ContextoLojaEntrada, alt: AlteracaoLoja): ContextoLoja {
  const cfg = base.configuracao ?? montarContextoLoja(base).configuracao;
  const entrada: ContextoLojaEntrada = {
    ...base,
    configuracao: {
      ...cfg,
      aliquotaImpostoVenda: alt.aliquotaImposto ?? cfg.aliquotaImpostoVenda,
      faturamentoReferenciaCentavos: alt.faturamentoReferenciaCentavos ?? cfg.faturamentoReferenciaCentavos,
      margemPadrao: alt.margemPadrao ?? cfg.margemPadrao,
    },
    despesas: alt.despesasFixasMensaisCentavos === undefined ? base.despesas : [{ valorCentavos: alt.despesasFixasMensaisCentavos, periodicidade: "mensal", tipo: "fixa" }],
  };
  const ctx = montarContextoLoja(entrada);
  return alt.taxaExtra ? { ...ctx, dv: ctx.dv.plus(alt.taxaExtra) } : ctx;
}

const BOM: readonly StatusRentabilidade[] = ["dentro_margem", "acima_margem"];
const RUIM: readonly StatusRentabilidade[] = ["abaixo_margem", "prejuizo"];

export function simularLoja(produtos: readonly ProdutoSimulado[], base: ContextoLojaEntrada, alt: AlteracaoLoja): ImpactoLoja {
  const antesCtx = montarContextoLoja(base);
  const depoisCtx = contextoAlterado(base, alt);
  const contagem = Object.fromEntries(
    (["dados_insuficientes", "prejuizo", "abaixo_margem", "dentro_margem", "acima_margem"] as const).map((k) => [k, { antes: 0, depois: 0 }]),
  ) as ImpactoLoja["contagem"];
  let lucroAntes = 0;
  let lucroDepois = 0;
  let pioram = 0;
  const linhas = produtos.map((p) => {
    const antes = precificarProduto(p, antesCtx);
    const depois = precificarProduto(p, depoisCtx);
    contagem[antes.status].antes += 1;
    contagem[depois.status].depois += 1;
    lucroAntes += antes.centavos.lucroEstimado ?? 0;
    lucroDepois += depois.centavos.lucroEstimado ?? 0;
    if (BOM.includes(antes.status) && RUIM.includes(depois.status)) pioram += 1;
    return { id: p.id, nome: p.nome, sku: p.sku, antes, depois };
  });
  return { contextoDepois: depoisCtx, linhas, contagem, lucroTotalAntes: lucroAntes, lucroTotalDepois: lucroDepois, pioram };
}
