/**
 * Números de cada produto para a tabela de precificação e os indicadores do topo.
 * Puro: recebe o produto já mapeado e o contexto da loja.
 */
import { arredondarCentavos, dec } from "@/lib/financeiro/decimal";
import { precificarProduto, type ContextoLoja, type ProdutoParaPrecificar } from "@/lib/financeiro/contexto";
import type { StatusRentabilidade } from "@/lib/financeiro/status";

export interface NumerosProduto {
  status: StatusRentabilidade;
  motivos: string[];
  /** Custo da peça: compra + frete + embalagem + outros (sem taxas nem despesas fixas). */
  custoPeca: number | null;
  /** Tudo que sai do preço praticado além do custo da peça: taxas, impostos, taxa fixa e despesas fixas. */
  encargos: number | null;
  sugerido: number | null;
  minimo: number | null;
  praticado: number | null;
  markup: number | null;
  lucro: number | null;
  margemLucro: number | null;
  descontoMaximo: number | null;
}

export function numerosProduto(p: ProdutoParaPrecificar, ctx: ContextoLoja): NumerosProduto {
  const r = precificarProduto(p, ctx);
  const custoPeca =
    p.custoAquisicaoCentavos === null ? null : p.custoAquisicaoCentavos + p.freteRateadoCentavos + p.embalagemCentavos + p.outrosCustosCentavos;
  // encargos = P − custo da peça − lucro (exato, arredondado só no fim)
  const encargos =
    custoPeca === null || r.exato.p === null || r.exato.lucroEstimado === null || r.exato.p.lte(0)
      ? null
      : arredondarCentavos(r.exato.p.minus(custoPeca).minus(r.exato.lucroEstimado));
  return {
    status: r.status,
    motivos: r.motivos,
    custoPeca,
    encargos,
    sugerido: r.centavos.precoSugerido,
    minimo: r.centavos.precoMinimo,
    praticado: p.precoPraticadoCentavos,
    markup: r.razoes.markupMultiplicador,
    lucro: r.centavos.lucroEstimado,
    margemLucro: r.razoes.margemLucro,
    descontoMaximo: r.razoes.descontoMaximo,
  };
}

export interface ResumoProdutos {
  /** Média simples dos markups (P ÷ CD) dos produtos com custo e preço. */
  markupMedio: number | null;
  /** Média simples das margens de lucro estimadas. */
  margemMedia: number | null;
  abaixoDaMargem: number;
  emPrejuizo: number;
  semDados: number;
  total: number;
}

export function resumirProdutos(lista: readonly NumerosProduto[]): ResumoProdutos {
  const markups = lista.map((n) => n.markup).filter((v): v is number => v !== null);
  const margens = lista.filter((n) => n.status !== "dados_insuficientes").map((n) => n.margemLucro).filter((v): v is number => v !== null);
  const media = (v: number[]) => (v.length === 0 ? null : v.reduce((a, b) => a.plus(b), dec(0)).div(v.length).toNumber());
  return {
    markupMedio: media(markups),
    margemMedia: media(margens),
    abaixoDaMargem: lista.filter((n) => n.status === "abaixo_margem").length,
    emPrejuizo: lista.filter((n) => n.status === "prejuizo").length,
    semDados: lista.filter((n) => n.status === "dados_insuficientes").length,
    total: lista.length,
  };
}

/** Ordem de gravidade usada para ordenar por status (pior primeiro). */
export const GRAVIDADE: Record<StatusRentabilidade, number> = {
  prejuizo: 0,
  abaixo_margem: 1,
  dados_insuficientes: 2,
  dentro_margem: 3,
  acima_margem: 4,
};
