"use client";

import { CheckCircle2, X, XCircle } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface Notificacao {
  id: number;
  tipo: "sucesso" | "erro";
  texto: string;
  link?: { href: string; rotulo: string };
}

const Contexto = createContext<(n: Omit<Notificacao, "id">) => void>(() => {});

export function useNotificar() {
  return useContext(Contexto);
}

export function ProvedorNotificacoes({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Notificacao[]>([]);
  const remover = useCallback((id: number) => setLista((l) => l.filter((n) => n.id !== id)), []);
  const notificar = useCallback(
    (n: Omit<Notificacao, "id">) => {
      const id = Date.now() + Math.random();
      setLista((l) => [...l.slice(-2), { ...n, id }]);
      setTimeout(() => remover(id), n.link ? 12000 : 5000);
    },
    [remover],
  );

  return (
    <Contexto.Provider value={notificar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4 lg:inset-x-auto lg:bottom-4 lg:right-6 lg:top-auto lg:items-end">
        {lista.map((n) => (
          <div
            key={n.id}
            role={n.tipo === "erro" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-linha bg-papel p-3.5 text-sm text-texto shadow-lg"
          >
            {n.tipo === "sucesso" ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-status-dentro" aria-hidden />
            ) : (
              <XCircle size={18} className="mt-0.5 shrink-0 text-status-prejuizo" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p>{n.texto}</p>
              {n.link && (
                <Link href={n.link.href} className="mt-1 inline-block font-semibold text-marrom underline underline-offset-2" onClick={() => remover(n.id)}>
                  {n.link.rotulo}
                </Link>
              )}
            </div>
            <button type="button" onClick={() => remover(n.id)} className="text-texto-suave hover:text-texto" aria-label="Fechar aviso">
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}
