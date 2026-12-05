import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variante = "primario" | "secundario" | "fantasma" | "perigo";
type Tamanho = "sm" | "md";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap";
const VARIANTES: Record<Variante, string> = {
  primario: "bg-marrom text-creme hover:opacity-90",
  secundario: "border border-linha bg-papel text-texto hover:border-caramelo",
  fantasma: "text-texto hover:bg-linha/60",
  perigo: "border border-status-prejuizo/40 bg-papel text-status-prejuizo hover:bg-status-prejuizo hover:text-white",
};
const TAMANHOS: Record<Tamanho, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
};

export function classesBotao(variante: Variante = "primario", tamanho: Tamanho = "md", extra = "") {
  return `${BASE} ${VARIANTES[variante]} ${TAMANHOS[tamanho]} ${extra}`;
}

interface BotaoProps extends ComponentProps<"button"> {
  variante?: Variante;
  tamanho?: Tamanho;
  carregando?: boolean;
}

export function Botao({ variante = "primario", tamanho = "md", carregando, className = "", children, disabled, type = "button", ...props }: BotaoProps) {
  return (
    <button type={type} className={classesBotao(variante, tamanho, className)} disabled={disabled || carregando} aria-busy={carregando} {...props}>
      {carregando && <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

interface BotaoLinkProps extends Omit<ComponentProps<typeof Link>, "className"> {
  variante?: Variante;
  tamanho?: Tamanho;
  className?: string;
  children: ReactNode;
}

export function BotaoLink({ variante = "primario", tamanho = "md", className = "", ...props }: BotaoLinkProps) {
  return <Link className={classesBotao(variante, tamanho, className)} {...props} />;
}
