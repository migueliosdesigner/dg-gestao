"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { carregarLoja, registrarImpacto } from "@/lib/dados/loja";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaCategoria, esquemaConfiguracoes } from "@/lib/validacao/cadastros";

export type ResultadoComImpacto = ResultadoAcao<{ eventoId: string; afetados: number } | null>;

export async function salvarConfiguracoes(_: ResultadoComImpacto, fd: FormData): Promise<ResultadoComImpacto> {
  const v = esquemaConfiguracoes.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase, uid } = sessao;

  const antes = (await carregarLoja(supabase)).contexto;
  const { error } = await supabase.from("configuracoes").upsert({ owner_id: uid, ...v.data }, { onConflict: "owner_id" });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };

  const impacto = await registrarImpacto(supabase, antes, "configuracao", null, "Configurações da loja alteradas");
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Configurações salvas.", dados: impacto };
}

export async function salvarCategoria(dados: { id?: string | null; tipo: string; nome: string; cor?: string | null }): Promise<ResultadoAcao<{ id: string }>> {
  const v = esquemaCategoria.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { id, ...campos } = v.data;
  const r = id
    ? await sessao.supabase.from("categorias").update(campos).eq("id", id).select("id").single()
    : await sessao.supabase.from("categorias").insert(campos).select("id").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Categoria salva.", dados: { id: r.data.id } };
}

export async function excluirCategoria(id: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  // Produtos e despesas ficam "sem categoria" (on delete set null), nada é apagado junto.
  const { error } = await sessao.supabase.from("categorias").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Categoria excluída." };
}
