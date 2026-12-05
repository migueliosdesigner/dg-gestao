/**
 * Motor de recálculo: compara cenários e propõe reajustes. Puro (sem banco).
 * Nunca altera preço: só gera propostas que a proprietária aprova.
 */
import { Decimal, dec } from "@/lib/financeiro/decimal";
import { precificarProduto, type ContextoLoja, type ProdutoParaPrecificar } from "@/lib/financeiro/contexto";
import type { StatusRentabilidade } from "@/lib/financeiro/status";

export interface ProdutoRecalculo extends ProdutoParaPrecificar {
  id: string;
  sku: string;
  nome: string;
}

// ---------------------------------------------------------------
// Relatório de impacto (antes × depois de uma mudança de custo/taxa/despesa/configuração)
// ---------------------------------------------------------------

export interface LinhaImpacto {
  produto_id: string;
  sku: string;
  nome: string;
  preco_praticado: number | null;
  sugerido_antes: number | null;
  sugerido_depois: number | null;
  /** Variação do sugerido em decimal (0,05 = +5%). null se algum lado não existe. */
  dif_pct: number | null;
  status_antes: StatusRentabilidade;
  status_depois: StatusRentabilidade;
  /** Proposta inicial de novo preço praticado: o novo sugerido (a proprietária pode editar). */
  preco_proposto: number | null;
}

const PESO_STATUS: Record<StatusRentabilidade, number> = {
  prejuizo: 0,
  dados_insuficientes: 1,
  abaixo_margem: 2,
  dentro_margem: 3,
  acima_margem: 4,
};

/**
 * Lista só os produtos afetados (sugerido ou status mudou), do pior status para o melhor.
 */
export function gerarRelatorioImpacto(
  produtos: readonly ProdutoRecalculo[],
  antes: ContextoLoja,
  depois: ContextoLoja,
): LinhaImpacto[] {
  const linhas: LinhaImpacto[] = [];
  for (const p of produtos) {
    const a = precificarProduto(p, antes);
    const d = precificarProduto(p, depois);
    const sa = a.centavos.precoSugerido;
    const sd = d.centavos.precoSugerido;
    if (sa === sd && a.status === d.status) continue;
    const difPct =
      a.exato.precoSugerido && d.exato.precoSugerido && a.exato.precoSugerido.gt(0)
        ? d.exato.precoSugerido.div(a.exato.precoSugerido).minus(1).toNumber()
        : null;
    linhas.push({
      produto_id: p.id,
      sku: p.sku,
      nome: p.nome,
      preco_praticado: p.precoPraticadoCentavos,
      sugerido_antes: sa,
      sugerido_depois: sd,
      dif_pct: difPct,
      status_antes: a.status,
      status_depois: d.status,
      preco_proposto: sd,
    });
  }
  return linhas.sort((x, y) => PESO_STATUS[x.status_depois] - PESO_STATUS[y.status_depois] || x.nome.localeCompare(y.nome, "pt-BR"));
}

// ---------------------------------------------------------------
// Reajuste em lote
// ---------------------------------------------------------------

export type RegraReajuste =
  | { tipo: "percentual"; percentual: number }
  | { tipo: "sugerido" }
  | { tipo: "preco"; precoCentavos: number };

/** centavos = sem arredondar · final_90 = próximo R$ X,90 · inteiro = próximo real cheio. Sempre para cima. */
export type Arredondamento = "centavos" | "final_90" | "inteiro";

export function arredondarPreco(centavos: number, modo: Arredondamento): number {
  if (modo === "centavos") return centavos;
  if (modo === "inteiro") return Math.ceil(centavos / 100) * 100;
  // final_90: menor valor terminado em ,90 que seja >= centavos
  const reais = Math.floor(centavos / 100);
  const candidato = reais * 100 + 90;
  return candidato >= centavos ? candidato : candidato + 100;
}

export interface PropostaReajuste {
  produto_id: string;
  sku: string;
  nome: string;
  preco_atual: number | null;
  preco_novo: number | null;
  status_atual: StatusRentabilidade;
  status_novo: StatusRentabilidade | null;
  lucro_atual: number | null;
  lucro_novo: number | null;
  /** Por que não há preço novo (ex.: sem preço atual para aplicar %). */
  aviso: string | null;
}

export function proporReajuste(
  produtos: readonly ProdutoRecalculo[],
  ctx: ContextoLoja,
  regra: RegraReajuste,
  arredondamento: Arredondamento,
): PropostaReajuste[] {
  return produtos.map((p) => {
    const atual = precificarProduto(p, ctx);
    let novoExato: Decimal | null = null;
    let aviso: string | null = null;

    if (regra.tipo === "percentual") {
      if (p.precoPraticadoCentavos === null || p.precoPraticadoCentavos <= 0) aviso = "Sem preço praticado para reajustar.";
      else novoExato = dec(p.precoPraticadoCentavos).mul(dec(1).plus(regra.percentual));
    } else if (regra.tipo === "sugerido") {
      if (atual.exato.precoSugerido === null) aviso = "Sem preço sugerido (confira custos e taxas).";
      else novoExato = atual.exato.precoSugerido;
    } else {
      novoExato = dec(regra.precoCentavos);
    }

    let precoNovo: number | null = null;
    if (novoExato !== null) {
      // Para cima ao centavo (nunca fica abaixo do alvo) e depois o arredondamento escolhido.
      precoNovo = arredondarPreco(novoExato.toDecimalPlaces(0, Decimal.ROUND_CEIL).toNumber(), arredondamento);
      if (precoNovo <= 0) {
        precoNovo = null;
        aviso = "O preço novo precisa ser maior que zero.";
      }
    }
    const novo = precoNovo === null ? null : precificarProduto({ ...p, precoPraticadoCentavos: precoNovo }, ctx);

    return {
      produto_id: p.id,
      sku: p.sku,
      nome: p.nome,
      preco_atual: p.precoPraticadoCentavos,
      preco_novo: precoNovo,
      status_atual: atual.status,
      status_novo: novo?.status ?? null,
      lucro_atual: atual.centavos.lucroEstimado,
      lucro_novo: novo?.centavos.lucroEstimado ?? null,
      aviso,
    };
  });
}
