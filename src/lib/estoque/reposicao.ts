/**
 * Lista de compras (reposição) a partir do estoque e das saídas recentes. Puro.
 *
 *   ritmo     = saídas nos últimos `diasHistorico` dias ÷ diasHistorico
 *   alvo      = máx(estoque mínimo, ⌈ritmo × coberturaDias⌉)
 *   sugerido  = alvo − máx(saldo, 0)       (só entra quando > 0)
 *
 * É uma sugestão: a dona da loja ajusta a quantidade com o fornecedor.
 */
import type { PecaEstoque } from "./painel";

export interface ItemReposicao {
  pecaId: string;
  peca: string;
  varianteId: string;
  rotulo: string;
  sku: string;
  saldo: number;
  minimo: number;
  saidas: number;
  sugerido: number;
  /** Custo de compra × sugerido (null se a peça não tem custo). */
  custoCentavos: number | null;
}

export function sugerirReposicao(pecas: readonly PecaEstoque[], opcoes: { diasHistorico: number; coberturaDias: number }): ItemReposicao[] {
  const lista: ItemReposicao[] = [];
  for (const p of pecas) {
    if (!p.ativo) continue;
    for (const v of p.variantes) {
      if (!v.ativo) continue;
      const ritmo = opcoes.diasHistorico > 0 ? v.saidas / opcoes.diasHistorico : 0;
      const alvo = Math.max(v.estoque_minimo, Math.ceil(ritmo * opcoes.coberturaDias - 1e-9));
      const sugerido = alvo - Math.max(v.saldo, 0);
      if (sugerido <= 0) continue;
      lista.push({
        pecaId: p.id,
        peca: p.nome,
        varianteId: v.variante_id,
        rotulo: v.rotulo,
        sku: v.sku,
        saldo: v.saldo,
        minimo: v.estoque_minimo,
        saidas: v.saidas,
        sugerido,
        custoCentavos: p.custoCompraCentavos == null ? null : p.custoCompraCentavos * sugerido,
      });
    }
  }
  return lista.sort((a, b) => a.peca.localeCompare(b.peca, "pt-BR") || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}

/** Texto para mandar ao fornecedor (WhatsApp ou copiar). */
export function textoReposicao(itens: readonly ItemReposicao[]): string {
  const porPeca = new Map<string, ItemReposicao[]>();
  for (const i of itens) porPeca.set(i.peca, [...(porPeca.get(i.peca) ?? []), i]);
  const blocos = [...porPeca.entries()].map(([peca, l]) => `*${peca}*\n${l.map((i) => `• ${i.rotulo}: ${i.sugerido} pç`).join("\n")}`);
  const total = itens.reduce((t, i) => t + i.sugerido, 0);
  return `Pedido de reposição (${total} peças)\n\n${blocos.join("\n\n")}`;
}
