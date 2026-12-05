"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { carregarLoja, registrarImpacto } from "@/lib/dados/loja";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaDespesa } from "@/lib/validacao/cadastros";

type Impacto = { eventoId: string; afetados: number } | null;

export async function salvarDespesa(_: ResultadoAcao<Impacto>, fd: FormData): Promise<ResultadoAcao<Impacto>> {
  const v = esquemaDespesa.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase } = sessao;

  const antes = (await carregarLoja(supabase)).contexto;
  const { id, ...campos } = v.data;
  const r = id
    ? await supabase.from("despesas").update(campos).eq("id", id).select("id").single()
    : await supabase.from("despesas").insert(campos).select("id").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };

  const impacto = await registrarImpacto(supabase, antes, "despesa", r.data.id, `Despesa ${id ? "alterada" : "cadastrada"}: ${campos.descricao}`);
  revalidatePath("/despesas");
  return { ok: true, mensagem: id ? "Despesa atualizada." : "Despesa cadastrada.", dados: impacto };
}

export async function alternarDespesa(id: string, ativa: boolean): Promise<ResultadoAcao<Impacto>> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const antes = (await carregarLoja(sessao.supabase)).contexto;
  const r = await sessao.supabase.from("despesas").update({ ativa }).eq("id", id).select("descricao").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };
  const impacto = await registrarImpacto(sessao.supabase, antes, "despesa", id, `Despesa ${ativa ? "reativada" : "desativada"}: ${r.data.descricao}`);
  revalidatePath("/despesas");
  return { ok: true, mensagem: ativa ? "Despesa reativada." : "Despesa desativada (fora do rateio).", dados: impacto };
}

export async function excluirDespesa(id: string): Promise<ResultadoAcao<Impacto>> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const antes = (await carregarLoja(sessao.supabase)).contexto;
  const r = await sessao.supabase.from("despesas").delete().eq("id", id).select("descricao").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };
  const impacto = await registrarImpacto(sessao.supabase, antes, "despesa", null, `Despesa excluída: ${r.data.descricao}`);
  revalidatePath("/despesas");
  return { ok: true, mensagem: "Despesa excluída.", dados: impacto };
}
