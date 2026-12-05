import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { lerEnvSupabase } from "./env";

const ROTAS_PUBLICAS = ["/login"];

function ehPublica(caminho: string) {
  return ROTAS_PUBLICAS.some((r) => caminho === r || caminho.startsWith(`${r}/`));
}

/**
 * Renova a sessão do Supabase nos cookies e redireciona para /login quem não está logada.
 * Checagem otimista: o layout protegido confere a sessão de novo no servidor.
 */
export async function atualizarSessao(request: NextRequest) {
  const caminho = request.nextUrl.pathname;
  const env = lerEnvSupabase();

  // Sem Supabase configurado, só a tela de login (que explica o que falta) fica acessível.
  if (!env) {
    if (ehPublica(caminho)) return NextResponse.next({ request });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.chaveAnon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaGravar) {
        for (const { name, value } of cookiesParaGravar) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesParaGravar) response.cookies.set(name, value, options);
      },
    },
  });

  // Não coloque código entre createServerClient e getClaims (recomendação do Supabase).
  const { data } = await supabase.auth.getClaims();
  const logada = Boolean(data?.claims?.sub);

  if (!logada && !ehPublica(caminho)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (caminho !== "/") url.searchParams.set("voltar", caminho);
    return copiarCookies(response, NextResponse.redirect(url));
  }

  if (logada && ehPublica(caminho)) {
    return copiarCookies(response, NextResponse.redirect(new URL("/dashboard", request.url)));
  }

  return response;
}

function copiarCookies(de: NextResponse, para: NextResponse) {
  for (const c of de.cookies.getAll()) para.cookies.set(c);
  return para;
}
