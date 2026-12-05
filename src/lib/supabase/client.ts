import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { exigirEnvSupabase } from "./env";

/** Cliente para Client Components (navegador). */
export function criarClienteNavegador() {
  const { url, chaveAnon } = exigirEnvSupabase();
  return createBrowserClient<Database>(url, chaveAnon);
}
