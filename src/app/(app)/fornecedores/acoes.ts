"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaFornecedor } from "@/lib/validacao/cadastros";

export async function salvarFornecedor(_: ResultadoAcao, fd: FormData): Promise<ResultadoAcao> {
  const v = esquemaFornecedor.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { id, ...campos } = v.data;
  const r = id
    ? await sessao.supabase.from("fornecedores").update(campos).eq("id", id)
    : await sessao.supabase.from("fornecedores").insert(campos);
  if (r.error) return { ok: false, erro: traduzirErroBanco(r.error) };
  revalidatePath("/fornecedores");
  return { ok: true, mensagem: "Fornecedor salvo." };
}

export async function alternarFornecedor(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("fornecedores").update({ ativo }).eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/fornecedores");
  return { ok: true, mensagem: ativo ? "Fornecedor reativado." : "Fornecedor desativado." };
}

export async function excluirFornecedor(id: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  // Produtos ficam sem fornecedor (on delete set null); avisamos antes no cliente.
  const { error } = await sessao.supabase.from("fornecedores").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/fornecedores");
  return { ok: true, mensagem: "Fornecedor excluído." };
}
