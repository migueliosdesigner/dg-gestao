import { CircleHelp } from "lucide-react";
import type { TextoExplicacao } from "@/lib/relatorios/explicacoes";

/** "O que é / como calcula / como melhorar" de uma métrica. Abre com clique ou toque (sem JavaScript). */
export function Explicacao({ titulo, texto }: { titulo: string; texto: TextoExplicacao }) {
  return (
    <details className="group relative inline-block align-middle">
      <summary className="flex size-5 cursor-pointer list-none items-center justify-center rounded-full text-texto-suave hover:text-marrom [&::-webkit-details-marker]:hidden" aria-label={`Entender: ${titulo}`}>
        <CircleHelp size={14} strokeWidth={1.8} aria-hidden />
      </summary>
      <div className="absolute left-1/2 z-30 mt-2 w-72 max-w-[calc(100vw-2.5rem)] -translate-x-1/2 rounded-xl border border-linha bg-papel p-3 text-left text-xs leading-relaxed text-texto shadow-lg sm:left-0 sm:translate-x-0">
        <p className="font-serif text-sm font-semibold text-marrom">{titulo}</p>
        <p className="mt-1"><span className="font-semibold">O que é: </span>{texto.oQueE}</p>
        <p className="mt-1"><span className="font-semibold">Como calcula: </span>{texto.calculo}</p>
        {texto.melhorar && <p className="mt-1"><span className="font-semibold">Como melhorar: </span>{texto.melhorar}</p>}
      </div>
    </details>
  );
}
