import type { ComponentProps } from "react";

/** Tabela densa no padrão dos painéis: cabeçalho creme em caixa alta pequena. */
export function Tabela({ className = "", ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full border-collapse text-sm ${className}`} {...props} />
    </div>
  );
}

export function Th({ className = "", alinhar = "esquerda", ...props }: ComponentProps<"th"> & { alinhar?: "esquerda" | "direita" | "centro" }) {
  const a = alinhar === "direita" ? "text-right" : alinhar === "centro" ? "text-center" : "text-left";
  return (
    <th
      className={`whitespace-nowrap border-b border-linha bg-creme/70 px-3 py-2.5 text-[0.68rem] font-semibold uppercase tracking-wider text-texto-suave ${a} ${className}`}
      {...props}
    />
  );
}

export function Td({ className = "", alinhar = "esquerda", ...props }: ComponentProps<"td"> & { alinhar?: "esquerda" | "direita" | "centro" }) {
  const a = alinhar === "direita" ? "text-right" : alinhar === "centro" ? "text-center" : "text-left";
  return <td className={`border-b border-linha px-3 py-2.5 align-middle ${a} ${className}`} {...props} />;
}
