import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Selo } from "./selo";

export function Cartao({ children, className = "", as: Tag = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <Tag className={`rounded-2xl border border-linha bg-papel ${className}`}>{children}</Tag>;
}

export function CabecalhoCartao({ titulo, descricao, acoes }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-linha px-5 py-4">
      <div className="min-w-0">
        <h2 className="font-serif text-xl font-semibold text-marrom">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-xs text-texto-suave">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

interface KpiProps {
  rotulo: string;
  valor: ReactNode;
  detalhe?: ReactNode;
  icone?: LucideIcon;
  tipo?: "estimado" | "realizado";
  destaque?: "normal" | "alerta";
  ajuda?: string;
  /** Botão "?" com o que é, como calcula e como melhorar. */
  explicacao?: ReactNode;
}

/** Indicador no estilo dos painéis da DG: rótulo pequeno, número em serifada. */
export function CartaoKpi({ rotulo, valor, detalhe, icone: Icone, tipo, destaque = "normal", ajuda, explicacao }: KpiProps) {
  return (
    <Cartao as="div" className="flex min-w-0 flex-col gap-1 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <p className="text-xs font-medium text-texto-suave" title={ajuda}>
            {rotulo}
          </p>
          {explicacao}
        </div>
        <div className="flex items-center gap-1.5">
          {tipo && <Selo tipo={tipo} />}
          {Icone && <Icone size={15} strokeWidth={1.6} className="text-texto-suave" aria-hidden />}
        </div>
      </div>
      <p className={`numeros truncate font-serif text-2xl font-semibold sm:text-3xl leading-tight ${destaque === "alerta" ? "text-status-prejuizo" : "text-marrom"}`}>{valor}</p>
      {detalhe && <p className="text-xs text-texto-suave">{detalhe}</p>}
    </Cartao>
  );
}
