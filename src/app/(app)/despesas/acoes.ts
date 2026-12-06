"use server";

import { revalidatePath } from "next/cache";
import { funcaoAusente, traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { carregarLoja, registrarImpacto } from "@/lib/dados/loja";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaConta, esquemaDespesa } from "@/lib/validacao/cadastros";

type Impacto = { eventoId: string; afetados: number } | null;

export async function salvarDespesa(_: ResultadoAcao<Impacto>, fd: FormData): Promise<ResultadoAcao<Impacto>> {
  const v = esquemaDespesa.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase } = sessao;

  const antes = (await carregarLoja(supabase)).contexto;
  const { id, data_referencia, ...resto } = v.data;
  const campos = { ...resto, ...(data_referencia ? { data_referencia } : {}) };
  const gravar = (c: Partial<typeof campos>) =>
    id ? supabase.from("despesas").update(c).eq("id", id).select("id").single() : supabase.from("despesas").insert(c as typeof campos).select("id").single();
  let r = await gravar(campos);
  // Banco sem a migration 0010 não tem dia_vencimento: salva o resto.
  if (r.error && /dia_vencimento/.test(r.error.message)) {
    r = await gravar({ ...campos, dia_vencimento: undefined });
  }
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

// ---------------------------------------------------------------
// Contas a pagar (migration 0010)
// ---------------------------------------------------------------
const AVISO_0010 = "Contas a pagar precisam da atualização do banco (migration 0010).";
const semTabela = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42P01" || e.code === "PGRST205" || funcaoAusente(e));

export async function gerarContasDoMes(mes: string): Promise<ResultadoAcao> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { ok: false, erro: "Mês inválido." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.rpc("gerar_contas_do_mes", { p_mes: `${mes}-01` });
  if (semTabela(error)) return { ok: false, erro: AVISO_0010 };
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/despesas");
  return { ok: true, mensagem: data ? `${data} conta(s) lançada(s).` : "As contas deste mês já estavam lançadas." };
}

export async function marcarConta(id: string, paga: boolean, dia: string): Promise<ResultadoAcao> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return { ok: false, erro: "Conta inválida." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("contas_pagar").update({ pago_em: paga ? dia : null }).eq("id", id);
  if (error) return { ok: false, erro: semTabela(error) ? AVISO_0010 : traduzirErroBanco(error) };
  revalidatePath("/despesas");
  return { ok: true, mensagem: paga ? "Conta marcada como paga." : "Conta voltou para a pagar." };
}

export async function salvarConta(_: ResultadoAcao, fd: FormData): Promise<ResultadoAcao> {
  const v = esquemaConta.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { id, ...c } = v.data;
  const competencia = `${c.vencimento.slice(0, 7)}-01`;
  const r = id
    ? await sessao.supabase.from("contas_pagar").update(c).eq("id", id)
    : await sessao.supabase.from("contas_pagar").insert({ ...c, competencia });
  if (r.error) return { ok: false, erro: semTabela(r.error) ? AVISO_0010 : traduzirErroBanco(r.error) };
  revalidatePath("/despesas");
  return { ok: true, mensagem: id ? "Conta atualizada." : "Conta lançada." };
}

export async function excluirConta(id: string): Promise<ResultadoAcao> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, erro: "Conta inválida." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("contas_pagar").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/despesas");
  return { ok: true, mensagem: "Conta excluída." };
}
