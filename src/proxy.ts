import { NextResponse, type NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/proxy";

// Next.js 16: "middleware" foi renomeado para "proxy". Protege todas as rotas exceto /login.
export async function proxy(request: NextRequest) {
  try {
    return await atualizarSessao(request);
  } catch (e) {
    // Nunca derrubar o site inteiro: registra no log e deixa a página seguir (o layout protegido confere a sessão de novo).
    console.error("[proxy] falha ao renovar a sessão:", e);
    const caminho = request.nextUrl.pathname;
    if (caminho === "/login" || caminho.startsWith("/login/")) return NextResponse.next({ request });
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|marca/|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
