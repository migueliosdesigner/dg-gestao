import type { NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/proxy";

// Next.js 16: "middleware" foi renomeado para "proxy". Protege todas as rotas exceto /login.
export async function proxy(request: NextRequest) {
  return atualizarSessao(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|marca/|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
