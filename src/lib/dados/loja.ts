import "server-only";
import { montarContextoLoja, type ContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { gerarRelatorioImpacto } from "@/lib/recalculo";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import {
  canalDeLinha,
  configuracaoDeLinha,
  despesaDeLinha,
  escolherPadrao,
  formaDeLinha,
  produtoParaRecalculo,
  type LinhaCanal,
  type LinhaConfiguracao,
  type LinhaDespesa,
  type LinhaFormaPagamento,
} from "./mapeadores";

export class ErroDados extends Error {
  constructor(
    mensagem: string,
    public codigo?: string,
  ) {
    super(mensagem);
  }
}

function checar<T>(r: { data: T | null; error: { message: string; code?: string } | null }, oQue: string): T {
  if (r.error) throw new ErroDados(`Erro ao carregar ${oQue}: ${r.error.message}`, r.error.code);
  return r.data as T;
}

export interface DadosLoja {
  configuracao: LinhaConfiguracao | null;
  despesas: LinhaDespesa[];
  formas: LinhaFormaPagamento[];
  canais: LinhaCanal[];
  contexto: ContextoLoja;
  /** Entradas do contexto em objetos simples (serializáveis), para recalcular no navegador. */
  entradas: ContextoLojaEntrada;
}

/** Tudo que define o preço de qualquer peça: configurações, despesas, forma e canal padrão. */
export async function carregarLoja(supabase: ClienteSupabase): Promise<DadosLoja> {
  const [cfg, desp, formas, canais] = await Promise.all([
    supabase.from("configuracoes").select("*").maybeSingle(),
    supabase.from("despesas").select("*").order("descricao"),
    supabase.from("formas_pagamento").select("*").order("nome"),
    supabase.from("canais_venda").select("*").order("nome"),
  ]);
  const configuracao = checar(cfg, "configurações");
  const despesas = checar(desp, "despesas") ?? [];
  const listaFormas = checar(formas, "formas de pagamento") ?? [];
  const listaCanais = checar(canais, "canais de venda") ?? [];

  const entradas: ContextoLojaEntrada = {
    configuracao: configuracaoDeLinha(configuracao),
    despesas: despesas.map(despesaDeLinha),
    formaPadrao: formaDeLinha(escolherPadrao(listaFormas, (f) => f.ativa)),
    canalPadrao: canalDeLinha(escolherPadrao(listaCanais, (c) => c.ativo)),
  };
  const contexto = montarContextoLoja(entradas);
  return { configuracao, despesas, formas: listaFormas, canais: listaCanais, contexto, entradas };
}

/**
 * Depois de mudar algo que afeta preços: compara o contexto de antes com o atual e,
 * se algum produto mudou, grava um relatório de impacto para a proprietária revisar.
 * Nunca altera preço.
 */
export async function registrarImpacto(
  supabase: ClienteSupabase,
  antes: ContextoLoja,
  origem: "despesa" | "forma_pagamento" | "canal" | "configuracao",
  origemId: string | null,
  descricao: string,
): Promise<{ eventoId: string; afetados: number } | null> {
  const [{ contexto: depois }, prods] = await Promise.all([
    carregarLoja(supabase),
    supabase.from("produtos").select("*").eq("ativo", true),
  ]);
  if (prods.error || !prods.data) return null;
  const linhas = gerarRelatorioImpacto(prods.data.map(produtoParaRecalculo), antes, depois);
  if (linhas.length === 0) return null;
  const { data, error } = await supabase
    .from("eventos_recalculo")
    .insert({ origem, origem_id: origemId, descricao, relatorio: JSON.parse(JSON.stringify(linhas)) })
    .select("id")
    .single();
  if (error || !data) return null;
  return { eventoId: data.id, afetados: linhas.length };
}
