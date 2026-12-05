"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./acoes";

const campoBase =
  "mt-1 block w-full rounded-lg border bg-papel px-3 py-2.5 text-texto outline-none transition-colors placeholder:text-texto-suave/60 focus:border-caramelo";

export function FormularioLogin({ voltar }: { voltar?: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});

  return (
    <form action={acao} className="space-y-4 rounded-2xl border border-linha bg-papel p-6" noValidate>
      {voltar && <input type="hidden" name="voltar" value={voltar} />}

      <div>
        <label htmlFor="email" className="text-sm font-semibold text-texto">
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={estado.email}
          aria-invalid={Boolean(estado.campos?.email)}
          aria-describedby={estado.campos?.email ? "erro-email" : undefined}
          className={`${campoBase} ${estado.campos?.email ? "border-erro" : "border-linha"}`}
        />
        {estado.campos?.email && (
          <p id="erro-email" className="mt-1 text-sm text-erro">
            {estado.campos.email}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="senha" className="text-sm font-semibold text-texto">
          Senha
        </label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(estado.campos?.senha)}
          aria-describedby={estado.campos?.senha ? "erro-senha" : undefined}
          className={`${campoBase} ${estado.campos?.senha ? "border-erro" : "border-linha"}`}
        />
        {estado.campos?.senha && (
          <p id="erro-senha" className="mt-1 text-sm text-erro">
            {estado.campos.senha}
          </p>
        )}
      </div>

      {estado.erro && (
        <p role="alert" className="rounded-lg bg-creme px-3 py-2 text-sm text-erro">
          {estado.erro}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-lg bg-marrom px-4 py-3 text-sm font-semibold text-creme transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
