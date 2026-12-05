"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo } from "@/lib/validacao/campos";
import { esquemaMeta } from "@/lib/validacao/operacao";

/** Cria ou troca a meta do mês (uma por mês). */
export async function salvarMeta(dados: unknown): Promise<ResultadoAcao> {
  const v = esquemaMeta.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira a meta.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase
    .from("metas")
    .upsert({ mes: `${v.data.mes}-01`, faturamento_centavos: v.data.faturamento_centavos, pecas: v.data.pecas, observacoes: v.data.observacoes }, { onConflict: "owner_id,mes" });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/dashboard");
  revalidatePath("/relatorios");
  return { ok: true, mensagem: "Meta salva." };
}

export async function removerMeta(mes: string): Promise<ResultadoAcao> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { ok: false, erro: "Mês inválido." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("metas").delete().eq("mes", `${mes}-01`);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/dashboard");
  revalidatePath("/relatorios");
  return { ok: true, mensagem: "Meta removida." };
}
