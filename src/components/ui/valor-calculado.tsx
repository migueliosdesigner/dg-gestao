import type { ReactNode } from "react";

/**
 * Campo calculado (não editável): texto sem borda, fundo levemente creme e ƒ com a fórmula ao passar o mouse.
 * Ver DESIGN.md · "Editável vs calculado".
 */
export function ValorCalculado({
  rotulo,
  valor,
  formula,
  destaque,
  className = "",
}: {
  rotulo: string;
  valor: ReactNode;
  formula: string;
  destaque?: boolean;
  className?: string;
}) {
  return (
    <div className={`group flex items-center justify-between gap-3 rounded-lg bg-calculado px-3 py-2 ${className}`}>
      <span className="flex items-center gap-1.5 text-xs text-texto-suave">
        {rotulo}
        <span
          className="cursor-help font-serif text-sm italic text-caramelo"
          title={formula}
          aria-label={`Fórmula: ${formula}`}
          tabIndex={0}
        >
          ƒ
        </span>
      </span>
      <span className={`numeros text-right ${destaque ? "font-serif text-2xl font-semibold text-marrom" : "text-sm font-semibold text-texto"}`}>{valor}</span>
    </div>
  );
}
