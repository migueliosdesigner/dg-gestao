import { CircleHelp } from "lucide-react";
import type { TextoExplicacao } from "@/lib/relatorios/explicacoes";

/** "O que é / como calcula / como melhorar" de uma métrica. Abre com clique ou toque (sem JavaScript). */
export function Explicacao({ titulo, texto }: { titulo: string; texto: TextoExplicacao }) {
  return (
    <details className="group relative inline-block align-middle">
      <summary className="flex size-5 cursor-pointer list-none items-center justify-center rounded-full text-texto-suave hover:text-marrom [&::-webkit-details-marker]:hidden" aria-label={`Entender: ${titulo}`}>
        <CircleHelp size={14} strokeWidth={1.8} aria-hidden />
      </summary>
      <span className="fixed inset-x-4 bottom-4 z-30 block rounded-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:mt-2 sm:w-72 sm:-translate-x-1/2 border border-linha bg-papel p-3 text-left text-xs leading-relaxed text-texto shadow-lg">
        <span className="block font-serif text-sm font-semibold text-marrom">{titulo}</span>
        <span className="mt-1 block"><span className="font-semibold">O que é: </span>{texto.oQueE}</span>
        <span className="mt-1 block"><span className="font-semibold">Como calcula: </span>{texto.calculo}</span>
        {texto.melhorar && <span className="mt-1 block"><span className="font-semibold">Como melhorar: </span>{texto.melhorar}</span>}
      </span>
    </details>
  );
}
