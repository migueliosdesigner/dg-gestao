"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { moverParaDia } from "@/lib/tarefas/datas";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaTarefa, tarefaParaLinha } from "@/lib/validacao/operacao";

const ID = /^[0-9a-f-]{36}$/i;

export async function salvarTarefa(_: ResultadoAcao, fd: FormData): Promise<ResultadoAcao> {
  const v = esquemaTarefa.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const linha = tarefaParaLinha(v.data);
  const r = v.data.id
    ? await sessao.supabase.from("tarefas").update(linha).eq("id", v.data.id)
    : await sessao.supabase.from("tarefas").insert({ ...linha, origem: linha.origem ?? "manual" });
  if (r.error) return { ok: false, erro: traduzirErroBanco(r.error) };
  revalidatePath("/tarefas");
  return { ok: true, mensagem: "Tarefa salva." };
}

export async function alterarStatusTarefa(id: string, status: "a_fazer" | "fazendo" | "feito"): Promise<ResultadoAcao> {
  if (!ID.test(id) || !["a_fazer", "fazendo", "feito"].includes(status)) return { ok: false, erro: "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("tarefas").update({ status }).eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/tarefas");
  return { ok: true, mensagem: status === "feito" ? "Tarefa concluída." : "Tarefa reaberta." };
}

/** Arrastar no calendário: muda o dia mantendo o horário. Em tarefa que repete, move a série inteira. */
export async function moverTarefa(id: string, novoDia: string): Promise<ResultadoAcao> {
  if (!ID.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(novoDia)) return { ok: false, erro: "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data: t, error: e1 } = await sessao.supabase.from("tarefas").select("inicio, fim, recorrencia").eq("id", id).maybeSingle();
  if (e1 || !t) return { ok: false, erro: traduzirErroBanco(e1) };
  const { error } = await sessao.supabase
    .from("tarefas")
    .update({ inicio: moverParaDia(t.inicio, novoDia), fim: t.fim ? moverParaDia(t.fim, novoDia) : null })
    .eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/tarefas");
  return { ok: true, mensagem: t.recorrencia ? "Série movida: as próximas repetições seguem a nova data." : "Tarefa movida." };
}

export async function excluirTarefa(id: string): Promise<ResultadoAcao> {
  if (!ID.test(id)) return { ok: false, erro: "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("tarefas").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/tarefas");
  return { ok: true, mensagem: "Tarefa excluída." };
}
