"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const CHAVE = "dg-tema";

/**
 * Aplica o tema antes da primeira pintura (evita piscar).
 * Preferência salva no navegador; sem preferência, segue o sistema.
 */
export function TemaScript() {
  const codigo = `(function(){try{var t=localStorage.getItem("${CHAVE}");var e=t?t==="escuro":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("escuro",e);if(localStorage.getItem("dg-menu")==="recolhido")document.documentElement.dataset.menu="recolhido";}catch(_){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: codigo }} />;
}

function assinar(aoMudar: () => void) {
  const obs = new MutationObserver(aoMudar);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}

const lerEscuro = () => document.documentElement.classList.contains("escuro");

export function BotaoTema({ className = "" }: { className?: string }) {
  const escuro = useSyncExternalStore(assinar, lerEscuro, () => false);

  function alternar() {
    const novo = !escuro;
    document.documentElement.classList.toggle("escuro", novo);
    try {
      localStorage.setItem(CHAVE, novo ? "escuro" : "claro");
    } catch {
      // navegador sem localStorage: o tema vale só nesta aba
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${className}`}
      aria-label={escuro ? "Usar tema claro" : "Usar tema escuro"}
    >
      {escuro ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
      <span>{escuro ? "Tema claro" : "Tema escuro"}</span>
    </button>
  );
}
