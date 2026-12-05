import "server-only";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "./server";

/** Para páginas: cliente Supabase da usuária logada, ou redireciona para o login. */
export async function obterSessao() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) redirect("/login");
  return { supabase, uid };
}

export type ClienteSupabase = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Para Server Actions: devolve null se a sessão caiu (a ação responde com erro amigável). */
export async function sessaoDaAcao(): Promise<{ supabase: ClienteSupabase; uid: string } | null> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  return uid ? { supabase, uid } : null;
}

export const ERRO_SESSAO = { ok: false as const, erro: "Sua sessão expirou. Entre de novo para continuar." };
