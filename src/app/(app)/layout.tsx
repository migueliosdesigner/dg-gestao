import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Sidebar } from "@/components/layout/sidebar";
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
    <div className="min-h-screen">
      <Sidebar email={email} />
      <main className="px-4 py-8 sm:px-8 lg:ml-64 lg:px-12 lg:py-12">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
