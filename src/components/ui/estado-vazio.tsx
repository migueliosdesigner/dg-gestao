import { Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Props {
  icone: LucideIcon;
  titulo: string;
  texto: string;
  itens?: string[];
  /** Selo de fase, ex.: "Disponível na Fase 2". */
  selo?: string;
}

/** Estado vazio honesto: explica o que vem e o próximo passo, sem dados de exemplo. */
export function EstadoVazio({ icone: Icone, titulo, texto, itens, selo }: Props) {
  return (
    <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-linha bg-papel p-8 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-creme text-marrom">
        <Icone size={22} strokeWidth={1.6} aria-hidden />
      </div>
      {selo && (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-caramelo px-3 py-1 text-xs font-semibold text-texto-suave">
          <Clock size={12} aria-hidden />
          {selo}
        </p>
      )}
      <h2 className="font-serif text-2xl text-marrom">{titulo}</h2>
      <p className="mt-2 text-texto-suave">{texto}</p>
      {itens && itens.length > 0 && (
        <ul className="mt-5 space-y-2 text-left text-sm text-texto">
          {itens.map((item) => (
            <li key={item} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-caramelo" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
