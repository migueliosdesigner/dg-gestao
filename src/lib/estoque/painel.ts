/**
 * Monta o painel de estoque (peças → variantes) a partir das linhas do banco.
 * Regras da aba Estoque da planilha: saldo = entradas − saídas ± ajustes; situação por variante.
 */
import { piorSituacao, situacaoEstoque, type SituacaoEstoque } from "./situacao";

export interface ProdutoEstoqueEntrada {
  id: string;
  sku: string;
  nome: string;
  categoria: string | null;
  foto: string | null;
  ativo: boolean;
  /** CD por peça (compra + frete + embalagem + outros); null se sem custo cadastrado. */
  custoCentavos: number | null;
  /** Só o custo de compra (o que vem na nota); é o que a entrada de estoque pode atualizar. */
  custoCompraCentavos?: number | null;
  precoCentavos: number | null;
}

export interface VarianteEstoqueEntrada {
  variante_id: string;
  produto_id: string;
  sku: string;
  tamanho: string | null;
  cor: string | null;
  estoque_minimo: number;
  saldo: number;
  ativo: boolean;
}

export interface MovimentoEntrada {
  variante_id: string;
  tipo: "entrada" | "saida" | "ajuste" | "devolucao";
  quantidade: number;
}

export interface VarianteEstoque extends VarianteEstoqueEntrada {
  rotulo: string;
  situacao: SituacaoEstoque;
  entradas: number;
  saidas: number;
}

export interface PecaEstoque extends ProdutoEstoqueEntrada {
  variantes: VarianteEstoque[];
  saldo: number;
  minimo: number;
  situacao: SituacaoEstoque;
  entradas: number;
  saidas: number;
  valorCustoCentavos: number;
  valorVendaCentavos: number;
}

export interface ResumoEstoque {
  pecas: number;
  valorCustoCentavos: number;
  valorVendaCentavos: number;
  variantesRepor: number;
  variantesSemEstoque: number;
  semCusto: number;
}

const ORDEM_TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "EG", "EGG", "U", "UN", "ÚNICO", "UNICO"];

/** Compara tamanhos na ordem da loja: PP, P, M, G, GG… depois números (34, 36…) e o resto em ordem alfabética. */
export function compararTamanhos(a: string | null, b: string | null): number {
  const x = (a ?? "").trim().toUpperCase();
  const y = (b ?? "").trim().toUpperCase();
  const ia = ORDEM_TAMANHOS.indexOf(x);
  const ib = ORDEM_TAMANHOS.indexOf(y);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return x.localeCompare(y, "pt-BR", { numeric: true });
}

export function rotuloVariante(v: { tamanho: string | null; cor: string | null; sku: string }): string {
  const partes = [v.cor, v.tamanho].filter((p) => p && p.trim() !== "");
  return partes.length ? partes.join(" · ") : v.sku;
}

/** Entradas (compras e devoluções) e saídas (vendas) do período; ajustes de contagem não entram em nenhuma das duas. */
function movimentosPorVariante(movs: readonly MovimentoEntrada[]) {
  const mapa = new Map<string, { entradas: number; saidas: number }>();
  for (const m of movs) {
    const a = mapa.get(m.variante_id) ?? { entradas: 0, saidas: 0 };
    if (m.tipo === "entrada" || m.tipo === "devolucao") a.entradas += m.quantidade;
    else if (m.tipo === "saida") a.saidas += -m.quantidade;
    mapa.set(m.variante_id, a);
  }
  return mapa;
}

export function montarPainelEstoque(
  produtos: readonly ProdutoEstoqueEntrada[],
  variantes: readonly VarianteEstoqueEntrada[],
  movimentos: readonly MovimentoEntrada[],
): { pecas: PecaEstoque[]; resumo: ResumoEstoque } {
  const movs = movimentosPorVariante(movimentos);
  const porProduto = new Map<string, VarianteEstoque[]>();
  for (const v of variantes) {
    if (!v.ativo) continue;
    const m = movs.get(v.variante_id) ?? { entradas: 0, saidas: 0 };
    const lista = porProduto.get(v.produto_id) ?? [];
    lista.push({ ...v, rotulo: rotuloVariante(v), situacao: situacaoEstoque(v.saldo, v.estoque_minimo), entradas: m.entradas, saidas: m.saidas });
    porProduto.set(v.produto_id, lista);
  }

  const resumo: ResumoEstoque = { pecas: 0, valorCustoCentavos: 0, valorVendaCentavos: 0, variantesRepor: 0, variantesSemEstoque: 0, semCusto: 0 };
  const pecas: PecaEstoque[] = [];
  for (const p of produtos) {
    const vs = (porProduto.get(p.id) ?? []).sort((a, b) => (a.cor ?? "").localeCompare(b.cor ?? "", "pt-BR") || compararTamanhos(a.tamanho, b.tamanho) || a.sku.localeCompare(b.sku));
    if (vs.length === 0) continue;
    const saldo = vs.reduce((t, v) => t + v.saldo, 0);
    // Valor de estoque só conta saldo positivo (saldo negativo é falta de lançamento, não dinheiro parado).
    const positivo = vs.reduce((t, v) => t + Math.max(0, v.saldo), 0);
    const peca: PecaEstoque = {
      ...p,
      variantes: vs,
      saldo,
      minimo: vs.reduce((t, v) => t + v.estoque_minimo, 0),
      situacao: piorSituacao(vs.map((v) => v.situacao)),
      entradas: vs.reduce((t, v) => t + v.entradas, 0),
      saidas: vs.reduce((t, v) => t + v.saidas, 0),
      valorCustoCentavos: (p.custoCentavos ?? 0) * positivo,
      valorVendaCentavos: (p.precoCentavos ?? 0) * positivo,
    };
    pecas.push(peca);
    if (!p.ativo) continue;
    resumo.pecas += positivo;
    resumo.valorCustoCentavos += peca.valorCustoCentavos;
    resumo.valorVendaCentavos += peca.valorVendaCentavos;
    if (p.custoCentavos === null && positivo > 0) resumo.semCusto += 1;
    for (const v of vs) {
      if (v.situacao === "repor") resumo.variantesRepor += 1;
      if (v.situacao === "sem_estoque") resumo.variantesSemEstoque += 1;
    }
  }
  return { pecas, resumo };
}
