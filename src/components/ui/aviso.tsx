import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

const TIPOS = {
  info: { icone: Info, classe: "border-caramelo/60 bg-papel text-texto" },
  alerta: { icone: AlertTriangle, classe: "border-status-abaixo/50 bg-status-abaixo/10 text-texto" },
  erro: { icone: XCircle, classe: "border-status-prejuizo/50 bg-status-prejuizo/10 text-texto" },
  sucesso: { icone: CheckCircle2, classe: "border-status-dentro/50 bg-status-dentro/10 text-texto" },
} as const;

export function Aviso({ tipo = "info", titulo, children, acoes }: { tipo?: keyof typeof TIPOS; titulo?: string; children?: ReactNode; acoes?: ReactNode }) {
  const { icone: Icone, classe } = TIPOS[tipo];
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`flex gap-3 rounded-xl border p-3.5 text-sm ${classe}`}>
      <Icone size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className={titulo ? "mt-0.5 text-texto-suave" : ""}>{children}</div>}
        {acoes && <div className="mt-2 flex flex-wrap gap-2">{acoes}</div>}
      </div>
    </div>
  );
}
