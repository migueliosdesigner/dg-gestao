/**
 * Variáveis públicas do Supabase (URL e chave anon/publishable).
 * A chave anon pode ir para o navegador: sem login, o RLS não deixa ler nada.
 * A service_role NUNCA entra aqui.
 */
export function lerEnvSupabase(): { url: string; chaveAnon: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chaveAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chaveAnon || url.includes("SEU-PROJETO")) return null;
  return { url, chaveAnon };
}

export function exigirEnvSupabase(): { url: string; chaveAnon: string } {
  const env = lerEnvSupabase();
  if (!env) {
    throw new Error(
      "Supabase não configurado: preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY em .env.local (veja .env.example).",
    );
  }
  return env;
}
