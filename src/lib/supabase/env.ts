/**
 * Variáveis públicas do Supabase (URL e chave anon/publishable).
 * A chave anon pode ir para o navegador: sem login, o RLS não deixa ler nada.
 * A service_role NUNCA entra aqui.
 */
/** Tira espaços, quebras de linha e aspas que costumam vir junto ao colar o valor (ex.: no painel da Vercel). */
export function limparValorEnv(v: string | undefined): string {
  return (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}

/** Chave pública: aceita o nome antigo (ANON_KEY) e o novo do Supabase (PUBLISHABLE_KEY). */
function lerChave(): string {
  return limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) || limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function lerEnvSupabase(): { url: string; chaveAnon: string } | null {
  // Acesso direto (sem desestruturar) para o Next embutir as variáveis NEXT_PUBLIC_ no build.
  const url = limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
  const chaveAnon = lerChave();
  if (!url || !chaveAnon || url.includes("SEU-PROJETO")) return null;
  try {
    if (!new URL(url).protocol.startsWith("http")) return null;
  } catch {
    return null;
  }
  return { url, chaveAnon };
}

/** O que falta ou está errado nas variáveis (sem mostrar os valores), para o aviso da tela de login. */
export function diagnosticoEnvSupabase(): string[] {
  const problemas: string[] = [];
  const url = limparValorEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const chave = lerChave();
  if (!url) problemas.push("NEXT_PUBLIC_SUPABASE_URL não foi encontrada.");
  else if (url.includes("SEU-PROJETO")) problemas.push("NEXT_PUBLIC_SUPABASE_URL ainda está com o valor de exemplo.");
  else if (!/^https?:\/\/[^\s/]+/.test(url)) problemas.push(`NEXT_PUBLIC_SUPABASE_URL não é um endereço válido: deve começar com https:// (começa com "${url.slice(0, 8)}…").`);
  if (!chave) problemas.push("NEXT_PUBLIC_SUPABASE_ANON_KEY (ou NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) não foi encontrada.");
  if (problemas.length === 0 && !lerEnvSupabase()) problemas.push("NEXT_PUBLIC_SUPABASE_URL existe, mas não é um endereço válido (confira se não há caracteres a mais).");
  return problemas;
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
