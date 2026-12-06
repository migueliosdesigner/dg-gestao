import { compararTamanhos } from "@/lib/estoque/painel";
import { formatarMoeda } from "@/lib/formatos";

/** Texto para divulgar uma peça no WhatsApp: nome, preço e o que tem disponível. */
export function textoCompartilharPeca(p: { nome: string; precoCentavos: number | null; variantes: readonly { tamanho: string | null; cor: string | null; saldo: number; ativo: boolean }[] }): string {
  const disp = p.variantes.filter((v) => v.ativo && v.saldo > 0);
  const tamanhos = [...new Set(disp.map((v) => v.tamanho?.trim()).filter((t): t is string => !!t))].sort(compararTamanhos);
  const cores = [...new Set(disp.map((v) => v.cor?.trim()).filter((c): c is string => !!c))];
  const linhas = [`*${p.nome}*`];
  if (p.precoCentavos !== null && p.precoCentavos > 0) linhas.push(formatarMoeda(p.precoCentavos));
  if (tamanhos.length) linhas.push(`Tamanhos: ${tamanhos.join(", ")}`);
  if (cores.length) linhas.push(`Cores: ${cores.join(", ")}`);
  if (disp.length === 0) linhas.push("Sob encomenda");
  linhas.push("", "Dany Gontijo Concept");
  return linhas.join("\n");
}
