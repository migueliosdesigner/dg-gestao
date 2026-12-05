import { z } from "zod";

/** Compartilhado entre o formulário de login e a Server Action. */
export const esquemaLogin = z.object({
  email: z.string().trim().min(1, "Informe o e-mail.").pipe(z.email("E-mail inválido.")),
  senha: z.string().min(1, "Informe a senha."),
});

export type DadosLogin = z.infer<typeof esquemaLogin>;

/** Só aceita caminhos internos (evita redirecionar para outro site depois do login). */
export function destinoSeguro(voltar: unknown): string {
  if (typeof voltar !== "string") return "/dashboard";
  if (!voltar.startsWith("/") || voltar.startsWith("//") || voltar.startsWith("/\\") || voltar.startsWith("/login")) {
    return "/dashboard";
  }
  return voltar;
}
