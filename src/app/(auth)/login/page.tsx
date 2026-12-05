import type { Metadata } from "next";
import { Logo } from "@/components/marca/logo";
import { lerEnvSupabase } from "@/lib/supabase/env";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin({ searchParams }: PageProps<"/login">) {
  const { voltar } = await searchParams;
  const configurado = lerEnvSupabase() !== null;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo tamanho={84} />
          <h1 className="mt-4 font-serif text-4xl text-marrom">DG Gestão</h1>
          <p className="mt-1 text-sm text-texto-suave">Dany Gontijo Concept · acesso restrito</p>
        </div>

        {!configurado && (
          <div role="status" className="mb-6 rounded-xl border border-caramelo bg-papel p-4 text-sm text-texto">
            <p className="font-semibold">Supabase ainda não configurado</p>
            <p className="mt-1 text-texto-suave">
              Copie <code>.env.example</code> para <code>.env.local</code>, preencha a URL e a chave anon do projeto e
              reinicie o <code>npm run dev</code>.
            </p>
          </div>
        )}

        <FormularioLogin voltar={typeof voltar === "string" ? voltar : undefined} />
      </div>
    </main>
  );
}
