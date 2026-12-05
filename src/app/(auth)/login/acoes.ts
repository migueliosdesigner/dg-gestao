"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";
import { lerEnvSupabase } from "@/lib/supabase/env";
import { destinoSeguro, esquemaLogin } from "@/lib/validacao/login";

export interface EstadoLogin {
  erro?: string;
  campos?: Partial<Record<"email" | "senha", string>>;
  email?: string;
}

export async function entrar(_anterior: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const email = String(formData.get("email") ?? "");
  const validado = esquemaLogin.safeParse({ email, senha: formData.get("senha") });
  if (!validado.success) {
    const campos: EstadoLogin["campos"] = {};
    for (const issue of validado.error.issues) {
      const campo = issue.path[0];
      if ((campo === "email" || campo === "senha") && !campos[campo]) campos[campo] = issue.message;
    }
    return { campos, email };
  }

  if (!lerEnvSupabase()) {
    return { erro: "O Supabase ainda não foi configurado neste computador (.env.local).", email };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: validado.data.email,
    password: validado.data.senha,
  });
  if (error) {
    // Mensagem genérica: não revela se o e-mail existe.
    const limite = error.status === 429;
    return {
      erro: limite ? "Muitas tentativas. Aguarde alguns minutos e tente de novo." : "E-mail ou senha incorretos.",
      email,
    };
  }

  redirect(destinoSeguro(formData.get("voltar")));
}

export async function sair() {
  if (lerEnvSupabase()) {
    const supabase = await criarClienteServidor();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
