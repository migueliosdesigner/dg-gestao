import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Sidebar } from "@/components/layout/sidebar";
import { ProvedorNotificacoes } from "@/components/ui/notificacoes";
import { lerEnvSupabase } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Tudo dentro de (app) exige sessão. O proxy já redireciona; aqui conferimos de novo no servidor. */
export default async function LayoutProtegido({ children }: LayoutProps<"/">) {
  // Sempre renderiza por requisição (nunca uma versão estática gerada no build).
  await connection();
  if (!lerEnvSupabase()) redirect("/login");

  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const email = typeof claims.email === "string" ? claims.email : null;

  return (
    <ProvedorNotificacoes>
    <div className="min-h-screen">
      <Sidebar email={email} />
      <main className="px-4 pb-16 pt-6 sm:px-6 lg:ml-60 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
    </ProvedorNotificacoes>
  );
}
