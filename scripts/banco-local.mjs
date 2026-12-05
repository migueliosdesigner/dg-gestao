// Postgres embarcado (PGlite) com o mínimo do Supabase: schema auth, auth.uid() lendo o
// "usuário logado" de uma configuração da sessão, papéis anon/authenticated e privilégios padrão.
// Usado pelos testes do banco e pelo gerador de tipos.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const PASTA_MIGRATIONS = join(fileURLToPath(new URL("..", import.meta.url)), "supabase", "migrations");

/** Migrations que dependem de recursos do Supabase que o PGlite não tem (Storage). */
const SO_NO_SUPABASE = (arquivo) => arquivo.includes("storage");

export async function criarBancoLocal() {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  for (const arquivo of readdirSync(PASTA_MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    if (SO_NO_SUPABASE(arquivo)) continue;
    await db.exec(readFileSync(join(PASTA_MIGRATIONS, arquivo), "utf8"));
  }
  return db;
}

/** Executa como a usuária `uid` (papel authenticated), como faria o PostgREST. null = anônimo. */
export async function comoUsuaria(db, uid, fn) {
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? ""]);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}
