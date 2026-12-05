import { AlertTriangle, ArrowDown, ArrowUp, CircleCheck, CircleHelp, type LucideIcon } from "lucide-react";
import { ROTULO_STATUS, type StatusRentabilidade } from "@/lib/financeiro/status";

const ESTILO: Record<StatusRentabilidade, { icone: LucideIcon; classe: string }> = {
  prejuizo: { icone: AlertTriangle, classe: "text-status-prejuizo border-status-prejuizo" },
  abaixo_margem: { icone: ArrowDown, classe: "text-status-abaixo border-status-abaixo" },
  dentro_margem: { icone: CircleCheck, classe: "text-status-dentro border-status-dentro" },
  acima_margem: { icone: ArrowUp, classe: "text-status-acima border-status-acima" },
  dados_insuficientes: { icone: CircleHelp, classe: "text-status-insuficiente border-status-insuficiente" },
};

/** Status de rentabilidade: sempre ícone + texto, nunca só cor. */
export function BadgeStatus({ status }: { status: StatusRentabilidade }) {
  const { icone: Icone, classe } = ESTILO[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${classe}`}>
      <Icone size={12} aria-hidden />
      {ROTULO_STATUS[status]}
    </span>
  );
}
