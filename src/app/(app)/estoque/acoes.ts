"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo } from "@/lib/validacao/campos";
import { esquemaAjuste, esquemaEntrada } from "@/lib/validacao/operacao";

function revalidar() {
  revalidatePath("/estoque");
  revalidatePath("/produtos");
  revalidatePath("/pdv");
}

export async function registrarEntrada(dados: unknown): Promise<ResultadoAcao> {
  const v = esquemaEntrada.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira as linhas.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.rpc("registrar_entrada", {
    p_itens: v.data.itens,
    p_documento: v.data.documento ?? undefined,
    p_observacao: v.data.observacao ?? undefined,
    p_atualizar_custo: v.data.atualizar_custo,
  });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar();
  const pecas = v.data.itens.reduce((t, i) => t + i.quantidade, 0);
  return { ok: true, mensagem: `Entrada registrada: ${pecas} peça(s) em ${data ?? v.data.itens.length} linha(s).` };
}

export async function ajustarEstoque(dados: unknown): Promise<ResultadoAcao> {
  const v = esquemaAjuste.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira a contagem.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.rpc("ajustar_estoque", {
    p_variante_id: v.data.variante_id,
    p_saldo_contado: v.data.saldo_contado,
    p_observacao: v.data.observacao ?? undefined,
  });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar();
  const dif = Number(data ?? 0);
  return { ok: true, mensagem: dif === 0 ? "Contagem confere com o sistema. Nada foi ajustado." : `Estoque ajustado em ${dif > 0 ? "+" : ""}${dif}.` };
}

export async function alterarMinimo(varianteId: string, minimo: number): Promise<ResultadoAcao> {
  if (!Number.isInteger(minimo) || minimo < 0 || minimo > 100000) return { ok: false, erro: "Use um número inteiro de zero para cima." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("produto_variantes").update({ estoque_minimo: minimo }).eq("id", varianteId);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar();
  return { ok: true, mensagem: "Estoque mínimo atualizado." };
}

/** Cria uma tarefa de reposição para hoje no calendário (origem: alerta de estoque). */
export async function criarTarefaReposicao(produtoId: string, titulo: string, descricao: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const ja = await sessao.supabase
    .from("tarefas")
    .select("id", { count: "exact", head: true })
    .eq("origem", "alerta:estoque")
    .eq("origem_id", produtoId)
    .neq("status", "feito");
  if (ja.error) return { ok: false, erro: traduzirErroBanco(ja.error) };
  if ((ja.count ?? 0) > 0) return { ok: false, erro: "Já existe uma tarefa de reposição em aberto para essa peça." };
  const { error } = await sessao.supabase.from("tarefas").insert({
    titulo: titulo.slice(0, 120),
    descricao: descricao.slice(0, 1000),
    inicio: `${hoje}T12:00:00-03:00`,
    dia_inteiro: true,
    prioridade: "alta",
    origem: "alerta:estoque",
    origem_id: produtoId,
  });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/tarefas");
  return { ok: true, mensagem: "Tarefa de reposição criada para hoje." };
}
