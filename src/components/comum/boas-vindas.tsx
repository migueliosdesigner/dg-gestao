"use client";

import { Check, ChevronRight, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Cartao } from "@/components/ui/cartao";

export const CHAVE_BOAS_VINDAS = "dg-boas-vindas";
const CHAVE_VISTOS = "dg-boas-vindas-vistos";
const EVENTO = "dg-boas-vindas";

export interface PassoBoasVindas {
  id: string;
  titulo: string;
  href: string;
  /** true = já feito, conferido nos dados. null = não dá para conferir (marca quando ela abre). */
  feito: boolean | null;
}

function assinar(aoMudar: () => void) {
  window.addEventListener("storage", aoMudar);
  window.addEventListener(EVENTO, aoMudar);
  return () => {
    window.removeEventListener("storage", aoMudar);
    window.removeEventListener(EVENTO, aoMudar);
  };
}
function ler(chave: string) {
  try {
    return localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
}
function gravar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // sem localStorage: vale só agora
  }
  window.dispatchEvent(new Event(EVENTO));
}

/**
 * Guia de primeiros passos no Início. Some quando ela dispensa (fica guardado no aparelho)
 * ou quando todos os passos estão feitos. Pode voltar pela Ajuda.
 */
export function BoasVindas({ passos }: { passos: PassoBoasVindas[] }) {
  // No servidor e na 1ª pintura: escondido (evita piscar para quem já dispensou).
  const dispensado = useSyncExternalStore(assinar, () => ler(CHAVE_BOAS_VINDAS) === "1", () => true);
  const vistos = useSyncExternalStore(assinar, () => ler(CHAVE_VISTOS), () => "");
  const lista = passos.map((p) => ({ ...p, ok: p.feito ?? vistos.split(",").includes(p.id) }));
  const feitos = lista.filter((p) => p.ok).length;
  if (dispensado || feitos === lista.length) return null;

  const marcarVisto = (id: string) => {
    const atuais = new Set(ler(CHAVE_VISTOS).split(",").filter(Boolean));
    atuais.add(id);
    gravar(CHAVE_VISTOS, [...atuais].join(","));
  };

  return (
    <Cartao className="mb-4 border-caramelo">
      <div className="flex items-start gap-3 px-4 pt-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-creme text-marrom">
          <Sparkles size={17} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-xl font-semibold text-marrom">Primeiros passos</h2>
          <p className="text-xs text-texto-suave">
            {feitos} de {lista.length} feitos. Com isso os números do Início ficam certos.
          </p>
        </div>
        <button type="button" onClick={() => gravar(CHAVE_BOAS_VINDAS, "1")} className="-mr-2 -mt-2 flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label="Dispensar o guia">
          <X size={18} aria-hidden />
        </button>
      </div>
      <ol className="grid gap-1 p-2 sm:grid-cols-2">
        {lista.map((p) => (
          <li key={p.id}>
            <Link href={p.href} onClick={() => p.feito === null && marcarVisto(p.id)} className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 text-sm hover:bg-calculado">
              <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${p.ok ? "border-status-dentro bg-status-dentro text-white" : "border-linha"}`}>{p.ok && <Check size={14} aria-hidden />}</span>
              <span className={`min-w-0 flex-1 ${p.ok ? "text-texto-suave line-through" : "text-texto"}`}>{p.titulo}</span>
              {!p.ok && <ChevronRight size={16} className="shrink-0 text-texto-suave" aria-hidden />}
            </Link>
          </li>
        ))}
      </ol>
      <p className="border-t border-linha px-4 py-2.5 text-xs text-texto-suave">
        Dúvida em algum passo?{" "}
        <Link href="/ajuda?t=primeiros-passos" className="font-semibold text-marrom underline-offset-4 hover:underline">
          Veja a ajuda
        </Link>
        .
      </p>
    </Cartao>
  );
}
