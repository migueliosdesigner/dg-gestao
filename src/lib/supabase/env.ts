/**
 * Variáveis públicas do Supabase (URL e chave anon/publishable).
 * A chave anon pode ir para o navegador: sem login, o RLS não deixa ler nada.
 * A service_role NUNCA entra aqui.
 */
/** Tira espaços, quebras de linha e aspas que costumam vir junto ao colar o valor (ex.: no painel da Vercel). */
export function limparValorEnv(v: string | undefined): string {
  return (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}

export function lerEnvSupabase(): { url: string; chaveAnon: string } | null {
  // Acesso direto (sem desestruturar) para o Next embutir as variáveis NEXT_PUBLIC_ no build.
  const url = limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
  const chaveAnon = limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!url || !chaveAnon || url.includes("SEU-PROJETO")) return null;
  try {
    if (!new URL(url).protocol.startsWith("http")) return null;
  } catch {
    return null;
  }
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
