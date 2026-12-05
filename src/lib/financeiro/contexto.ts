import type { Decimal } from "./decimal";
import { despesasVariaveis, rateioFixo, type Duplicidade, type MetodoRateio, type RateioResultado, type Taxa } from "./composicao";
import { despesasFixasMensais, type DespesaParaRateio } from "./periodicidade";
import { calcularPrecificacao, type PrecificacaoResultado } from "./precificacao";
import { TOLERANCIA_PADRAO } from "./status";

/** Parâmetros da loja (tabela `configuracoes`). Valores padrão iguais aos da migration. */
export interface ConfiguracaoLoja {
  faturamentoReferenciaCentavos: number;
  metodoRateio: MetodoRateio;
  pecasPrevistasMes: number | null;
  /** Valor por peça digitado. null = calcular despesas fixas ÷ peças previstas. */
  valorFixoPorPecaCentavos: number | null;
  margemPadrao: number;
  toleranciaMargem: number;
  aliquotaImpostoVenda: number;
}

export const CONFIGURACAO_PADRAO: ConfiguracaoLoja = {
  faturamentoReferenciaCentavos: 0,
  metodoRateio: "percentual",
  pecasPrevistasMes: null,
  valorFixoPorPecaCentavos: null,
  margemPadrao: 0.2,
  toleranciaMargem: TOLERANCIA_PADRAO,
  aliquotaImpostoVenda: 0,
};

export interface FormaPagamentoContexto {
  nome: string;
  taxaPercentual: number;
  taxaFixaCentavos: number;
}

export interface CanalContexto {
  nome: string;
  taxaPercentual: number;
  comissaoPercentual: number;
}

export interface ContextoLojaEntrada {
  configuracao: ConfiguracaoLoja | null;
  despesas: readonly DespesaParaRateio[];
  /** Forma de pagamento marcada como padrão para a precificação (ou null se nenhuma). */
  formaPadrao: FormaPagamentoContexto | null;
  /** Canal marcado como padrão para a precificação (ou null se nenhum). */
  canalPadrao: CanalContexto | null;
}

export interface ContextoLoja {
  configuracao: ConfiguracaoLoja;
  despesasFixasMensaisCentavos: Decimal;
  rateio: RateioResultado;
  taxas: Taxa[];
  dv: Decimal;
  duplicidades: Duplicidade[];
  taxaFixaVendaCentavos: number;
  formaPadrao: FormaPagamentoContexto | null;
  canalPadrao: CanalContexto | null;
}

/** Junta configurações, despesas e taxas padrão no contexto usado para precificar qualquer peça. */
export function montarContextoLoja(e: ContextoLojaEntrada): ContextoLoja {
  const configuracao = e.configuracao ?? CONFIGURACAO_PADRAO;
  const fixas = despesasFixasMensais(e.despesas);
  const rateio = rateioFixo({
    metodo: configuracao.metodoRateio,
    despesasFixasMensaisCentavos: fixas,
    faturamentoReferenciaCentavos: configuracao.faturamentoReferenciaCentavos,
    pecasPrevistasMes: configuracao.pecasPrevistasMes,
    valorPorPecaManualCentavos: configuracao.valorFixoPorPecaCentavos,
  });

  const taxas: Taxa[] = [];
  if (configuracao.aliquotaImpostoVenda > 0) {
    taxas.push({ chave: "imposto", origem: "Configurações", percentual: configuracao.aliquotaImpostoVenda });
  }
  if (e.formaPadrao && e.formaPadrao.taxaPercentual > 0) {
    taxas.push({ chave: "pagamento", origem: `Forma de pagamento: ${e.formaPadrao.nome}`, percentual: e.formaPadrao.taxaPercentual });
  }
  if (e.canalPadrao && e.canalPadrao.taxaPercentual > 0) {
    taxas.push({ chave: "canal", origem: `Canal: ${e.canalPadrao.nome}`, percentual: e.canalPadrao.taxaPercentual });
  }
  if (e.canalPadrao && e.canalPadrao.comissaoPercentual > 0) {
    taxas.push({ chave: "comissao", origem: `Canal: ${e.canalPadrao.nome}`, percentual: e.canalPadrao.comissaoPercentual });
  }
  const { dv, duplicidades } = despesasVariaveis(taxas);

  return {
    configuracao,
    despesasFixasMensaisCentavos: fixas,
    rateio,
    taxas,
    dv,
    duplicidades,
    taxaFixaVendaCentavos: e.formaPadrao?.taxaFixaCentavos ?? 0,
    formaPadrao: e.formaPadrao,
    canalPadrao: e.canalPadrao,
  };
}

/** Campos de um produto usados na precificação (tabela `produtos`). */
export interface ProdutoParaPrecificar {
  custoAquisicaoCentavos: number | null;
  freteRateadoCentavos: number;
  embalagemCentavos: number;
  outrosCustosCentavos: number;
  /** null = usa a margem padrão da loja. */
  margemDesejada: number | null;
  precoPraticadoCentavos: number | null;
}

export function precificarProduto(p: ProdutoParaPrecificar, ctx: ContextoLoja): PrecificacaoResultado {
  return calcularPrecificacao({
    custos: {
      custoAquisicaoCentavos: p.custoAquisicaoCentavos,
      freteRateadoCentavos: p.freteRateadoCentavos,
      embalagemCentavos: p.embalagemCentavos,
      outrosCustosCentavos: p.outrosCustosCentavos,
      taxaFixaVendaCentavos: ctx.taxaFixaVendaCentavos,
    },
    dv: ctx.dv,
    rf: ctx.rateio.rf,
    valorFixoPorPecaCentavos: ctx.rateio.valorPorPecaCentavos,
    margemDesejada: p.margemDesejada ?? ctx.configuracao.margemPadrao,
    precoPraticadoCentavos: p.precoPraticadoCentavos,
    toleranciaMargem: ctx.configuracao.toleranciaMargem,
  });
}
