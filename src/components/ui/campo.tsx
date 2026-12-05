"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { reaisParaCentavos } from "@/lib/formatos";

export const CLASSE_ENTRADA =
  "block w-full rounded-lg border border-linha bg-papel px-3 py-2 text-sm text-texto outline-none transition-colors placeholder:text-texto-suave/60 focus:border-caramelo aria-[invalid=true]:border-erro disabled:opacity-60";

interface EnvoltorioProps {
  rotulo: string;
  erro?: string;
  ajuda?: ReactNode;
  obrigatorio?: boolean;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
  className?: string;
}

/** Rótulo + controle + ajuda/erro, com ids de acessibilidade ligados. */
export function Envoltorio({ rotulo, erro, ajuda, obrigatorio, children, className = "" }: EnvoltorioProps) {
  const id = useId();
  const descr = erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined;
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-texto">
        {rotulo}
        {obrigatorio && <span className="text-erro"> *</span>}
      </label>
      {children({ id, "aria-invalid": Boolean(erro), "aria-describedby": descr })}
      {erro ? (
        <p id={`${id}-erro`} className="mt-1 text-xs text-erro">
          {erro}
        </p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="mt-1 text-xs text-texto-suave">
          {ajuda}
        </p>
      ) : null}
    </div>
  );
}

type BaseProps = { rotulo: string; erro?: string; ajuda?: ReactNode; obrigatorio?: boolean; classeEnvoltorio?: string };

export function Campo({ rotulo, erro, ajuda, obrigatorio, classeEnvoltorio, className = "", ...props }: BaseProps & ComponentProps<"input">) {
  return (
    <Envoltorio rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio} className={classeEnvoltorio}>
      {(a) => <input {...a} required={obrigatorio} className={`${CLASSE_ENTRADA} ${className}`} {...props} />}
    </Envoltorio>
  );
}

export function Selecao({ rotulo, erro, ajuda, obrigatorio, classeEnvoltorio, className = "", children, ...props }: BaseProps & ComponentProps<"select">) {
  return (
    <Envoltorio rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio} className={classeEnvoltorio}>
      {(a) => (
        <select {...a} required={obrigatorio} className={`${CLASSE_ENTRADA} ${className}`} {...props}>
          {children}
        </select>
      )}
    </Envoltorio>
  );
}

export function AreaTexto({ rotulo, erro, ajuda, obrigatorio, classeEnvoltorio, className = "", ...props }: BaseProps & ComponentProps<"textarea">) {
  return (
    <Envoltorio rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio} className={classeEnvoltorio}>
      {(a) => <textarea {...a} rows={3} className={`${CLASSE_ENTRADA} ${className}`} {...props} />}
    </Envoltorio>
  );
}

/** Formata centavos como o usuário digita em reais: 4990 → "49,90". */
export function centavosParaTexto(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return "";
  const negativo = centavos < 0;
  const abs = Math.abs(centavos);
  const inteiro = Math.floor(abs / 100).toLocaleString("pt-BR");
  return `${negativo ? "-" : ""}${inteiro},${String(abs % 100).padStart(2, "0")}`;
}

/** Decimal → texto de percentual: 0.085 → "8,5". */
export function decimalParaTextoPercentual(decimal: number | null | undefined): string {
  if (decimal === null || decimal === undefined) return "";
  return String(Math.round(decimal * 1e6) / 1e4).replace(".", ",");
}

interface CampoNumericoProps extends BaseProps {
  name?: string;
  /** Modo controlado: texto digitado. */
  valor?: string;
  aoMudar?: (texto: string) => void;
  /** Modo não controlado. */
  valorInicial?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

function CampoComAfixo({ prefixo, sufixo, formatar, ...p }: CampoNumericoProps & { prefixo?: string; sufixo?: string; formatar?: (t: string) => string }) {
  const [interno, setInterno] = useState(p.valorInicial ?? "");
  const texto = p.valor ?? interno;
  const mudar = (t: string) => (p.aoMudar ? p.aoMudar(t) : setInterno(t));
  return (
    <Envoltorio rotulo={p.rotulo} erro={p.erro} ajuda={p.ajuda} obrigatorio={p.obrigatorio} className={p.classeEnvoltorio}>
      {(a) => (
        <div className="relative">
          {prefixo && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-texto-suave">{prefixo}</span>}
          <input
            {...a}
            name={p.name}
            inputMode="decimal"
            autoComplete="off"
            required={p.obrigatorio}
            disabled={p.disabled}
            placeholder={p.placeholder}
            value={texto}
            onChange={(e) => mudar(e.target.value)}
            onBlur={() => formatar && texto.trim() !== "" && mudar(formatar(texto))}
            className={`${CLASSE_ENTRADA} text-right ${prefixo ? "pl-9" : ""} ${sufixo ? "pr-8" : ""} ${p.className ?? ""}`}
          />
          {sufixo && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-texto-suave">{sufixo}</span>}
        </div>
      )}
    </Envoltorio>
  );
}

/** Valor em reais. Ao sair do campo, normaliza para "1.234,56". O servidor converte para centavos. */
export function CampoMoeda(props: CampoNumericoProps) {
  return (
    <CampoComAfixo
      {...props}
      prefixo="R$"
      formatar={(t) => {
        const c = reaisParaCentavos(t);
        return c === null ? t : centavosParaTexto(c);
      }}
    />
  );
}

/** Percentual digitado como "8" ou "8,5" (o servidor converte para 0,08 / 0,085). */
export function CampoPercentual(props: CampoNumericoProps) {
  return <CampoComAfixo {...props} sufixo="%" formatar={(t) => t.replace(".", ",").replace(/[^\d,-]/g, "")} />;
}

export function CaixaMarcacao({ rotulo, ajuda, ...props }: { rotulo: string; ajuda?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <input id={id} type="checkbox" className="mt-0.5 size-4 accent-[var(--marrom)]" {...props} />
      <label htmlFor={id} className="text-sm text-texto">
        {rotulo}
        {ajuda && <span className="block text-xs text-texto-suave">{ajuda}</span>}
      </label>
    </div>
  );
}
