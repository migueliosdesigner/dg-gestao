import "server-only";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { ErroDados } from "./loja";

/** Lança ErroDados (com o código do banco) se a consulta falhou; senão devolve os dados. */
export function exigir<T>(r: { data: T | null; error: { message: string; code?: string } | null }, oQue: string): T {
  if (r.error) throw new ErroDados(`Erro ao carregar ${oQue}: ${r.error.message}`, r.error.code);
  return (r.data ?? []) as T;
}

export async function listarCategorias(supabase: ClienteSupabase, tipo: "produto" | "despesa" | "tarefa") {
  return exigir(await supabase.from("categorias").select("*").eq("tipo", tipo).order("nome"), "categorias");
}

export async function listarFornecedores(supabase: ClienteSupabase) {
  return exigir(await supabase.from("fornecedores").select("*").order("nome"), "fornecedores");
}

/**
 * Busca todas as linhas em páginas de 1.000 (o Supabase devolve no máximo 1.000 linhas por consulta,
 * mesmo com `.limit()` maior). A consulta precisa de uma ordem estável (ex.: data e id).
 */
export async function buscarTodas<T>(
  montar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
  oQue: string,
): Promise<T[]> {
  const PAGINA = 1000;
  const todas: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const linhas = exigir(await montar(de, de + PAGINA - 1), oQue);
    todas.push(...linhas);
    if (linhas.length < PAGINA) return todas;
  }
}
