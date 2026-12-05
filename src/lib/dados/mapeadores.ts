/** Converte linhas do banco nos tipos do motor financeiro (puro, sem I/O). */
import type { ConfiguracaoLoja, FormaPagamentoContexto, CanalContexto, ProdutoParaPrecificar } from "@/lib/financeiro/contexto";
import type { DespesaParaRateio, Periodicidade } from "@/lib/financeiro/periodicidade";
import type { ProdutoRecalculo } from "@/lib/recalculo";
import type { Tables } from "@/lib/supabase/database.types";

export type LinhaConfiguracao = Tables<"configuracoes">;
export type LinhaDespesa = Tables<"despesas">;
export type LinhaFormaPagamento = Tables<"formas_pagamento">;
export type LinhaCanal = Tables<"canais_venda">;
export type LinhaProduto = Tables<"produtos">;
export type LinhaCategoria = Tables<"categorias">;
export type LinhaFornecedor = Tables<"fornecedores">;
export type LinhaVariante = Tables<"produto_variantes">;

export function configuracaoDeLinha(c: LinhaConfiguracao | null): ConfiguracaoLoja | null {
  if (!c) return null;
  return {
    faturamentoReferenciaCentavos: Number(c.faturamento_referencia_centavos),
    metodoRateio: c.metodo_rateio === "valor_por_peca" ? "valor_por_peca" : "percentual",
    pecasPrevistasMes: c.pecas_previstas_mes,
    valorFixoPorPecaCentavos: c.valor_fixo_por_peca_centavos === null ? null : Number(c.valor_fixo_por_peca_centavos),
    margemPadrao: Number(c.margem_padrao),
    toleranciaMargem: Number(c.tolerancia_margem),
    aliquotaImpostoVenda: Number(c.aliquota_imposto_venda),
  };
}

export function despesaDeLinha(d: Pick<LinhaDespesa, "valor_centavos" | "periodicidade" | "ativa" | "tipo">): DespesaParaRateio {
  return {
    valorCentavos: Number(d.valor_centavos),
    periodicidade: d.periodicidade as Periodicidade,
    ativa: d.ativa,
    tipo: d.tipo === "variavel" ? "variavel" : "fixa",
  };
}

export function formaDeLinha(f: LinhaFormaPagamento | null | undefined): FormaPagamentoContexto | null {
  if (!f) return null;
  return { nome: f.nome, taxaPercentual: Number(f.taxa_percentual), taxaFixaCentavos: Number(f.taxa_fixa_centavos) };
}

export function canalDeLinha(c: LinhaCanal | null | undefined): CanalContexto | null {
  if (!c) return null;
  return { nome: c.nome, taxaPercentual: Number(c.taxa_percentual), comissaoPercentual: Number(c.comissao_percentual) };
}

export function produtoParaPrecificar(
  p: Pick<
    LinhaProduto,
    "custo_aquisicao_centavos" | "frete_rateado_centavos" | "embalagem_centavos" | "outros_custos_centavos" | "margem_desejada" | "preco_praticado_centavos"
  >,
): ProdutoParaPrecificar {
  return {
    custoAquisicaoCentavos: p.custo_aquisicao_centavos === null ? null : Number(p.custo_aquisicao_centavos),
    freteRateadoCentavos: Number(p.frete_rateado_centavos),
    embalagemCentavos: Number(p.embalagem_centavos),
    outrosCustosCentavos: Number(p.outros_custos_centavos),
    margemDesejada: p.margem_desejada === null ? null : Number(p.margem_desejada),
    precoPraticadoCentavos: p.preco_praticado_centavos === null ? null : Number(p.preco_praticado_centavos),
  };
}

export function produtoParaRecalculo(p: LinhaProduto): ProdutoRecalculo {
  return { id: p.id, sku: p.sku, nome: p.nome, ...produtoParaPrecificar(p) };
}

/** A forma/canal padrão ativa (a primeira marcada, se houver mais de uma). */
export function escolherPadrao<T extends { padrao_precificacao: boolean }>(lista: readonly T[], ativo: (x: T) => boolean): T | null {
  return lista.find((x) => x.padrao_precificacao && ativo(x)) ?? null;
}
