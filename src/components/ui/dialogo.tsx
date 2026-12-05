"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Janela modal com <dialog> nativo (foco preso, Esc fecha).
 * No celular ocupa a parte de baixo da tela; no computador fica centralizada.
 */
export function Dialogo({
  aberto,
  aoFechar,
  titulo,
  descricao,
  children,
  largura = "sm:max-w-lg",
}: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  largura?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar();
      }}
      className={`m-0 mt-auto w-full max-w-none rounded-t-2xl border border-linha bg-papel p-0 text-texto backdrop:bg-black/40 sm:m-auto sm:rounded-2xl ${largura}`}
    >
      {aberto && (
        <div className="max-h-[88vh] overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-linha bg-papel px-5 py-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-marrom">{titulo}</h2>
              {descricao && <p className="mt-0.5 text-xs text-texto-suave">{descricao}</p>}
            </div>
            <button type="button" onClick={aoFechar} className="rounded-lg p-1.5 text-texto-suave hover:bg-creme" aria-label="Fechar">
              <X size={18} aria-hidden />
            </button>
          </div>
          <div className="px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}
