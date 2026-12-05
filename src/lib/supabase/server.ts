import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { exigirEnvSupabase } from "./env";

/** Cliente para Server Components, Server Actions e Route Handlers. Crie um por requisição. */
export async function criarClienteServidor() {
  const { url, chaveAnon } = exigirEnvSupabase();
  const cookieStore = await cookies();
  return createServerClient<Database>(url, chaveAnon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesParaGravar) {
        try {
          for (const { name, value, options } of cookiesParaGravar) cookieStore.set(name, value, options);
        } catch {
          // Chamado de um Server Component (não pode gravar cookie). O proxy renova a sessão.
        }
      },
    },
  });
}
