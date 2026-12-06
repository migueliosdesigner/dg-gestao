"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaCliente } from "@/lib/validacao/operacao";

export async function salvarCliente(_: ResultadoAcao<{ id: string; nome: string }>, fd: FormData): Promise<ResultadoAcao<{ id: string; nome: string }>> {
  const v = esquemaCliente.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { id, ...campos } = v.data;
  const gravar = (c: typeof campos) => (id ? sessao.supabase.from("clientes").update(c).eq("id", id).select("id, nome").single() : sessao.supabase.from("clientes").insert(c).select("id, nome").single());
  let r = await gravar(campos);
  // Banco sem a migration 0010: grava sem tamanhos, preferências e consentimento.
  if (r.error && /tamanhos|preferencias|aceita_mensagens/.test(r.error.message)) r = await gravar({ ...campos, tamanhos: undefined, preferencias: undefined, aceita_mensagens: undefined } as unknown as typeof campos);
  revalidatePath("/clientes");
  revalidatePath("/pdv");
  if (id) revalidatePath(`/clientes/${id}`);
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };
  return { ok: true, mensagem: "Cliente salva.", dados: r.data };
}

export async function alternarCliente(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("clientes").update({ ativo }).eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/clientes");
  return { ok: true, mensagem: ativo ? "Cliente reativada." : "Cliente desativada." };
}

export async function excluirCliente(id: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  // Pedidos ficam sem cliente (on delete set null); o histórico de vendas continua.
  const { error } = await sessao.supabase.from("clientes").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/clientes");
  return { ok: true, mensagem: "Cliente excluída." };
}
