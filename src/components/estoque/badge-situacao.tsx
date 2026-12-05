import { AlertTriangle, CircleCheck, PackageX, type LucideIcon } from "lucide-react";
import { ROTULO_SITUACAO, type SituacaoEstoque } from "@/lib/estoque/situacao";

const ESTILO: Record<SituacaoEstoque, { icone: LucideIcon; classe: string }> = {
  sem_estoque: { icone: PackageX, classe: "text-status-prejuizo border-status-prejuizo" },
  repor: { icone: AlertTriangle, classe: "text-status-abaixo border-status-abaixo" },
  ok: { icone: CircleCheck, classe: "text-status-dentro border-status-dentro" },
};

/** Situação de estoque: sempre ícone + texto. */
export function BadgeSituacao({ situacao }: { situacao: SituacaoEstoque }) {
  const { icone: Icone, classe } = ESTILO[situacao];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${classe}`}>
      <Icone size={12} aria-hidden />
      {ROTULO_SITUACAO[situacao]}
    </span>
  );
}

export const FUNDO_SITUACAO: Record<SituacaoEstoque, string> = {
  sem_estoque: "bg-status-prejuizo/12 text-status-prejuizo",
  repor: "bg-status-abaixo/15 text-status-abaixo",
  ok: "bg-status-dentro/10 text-texto",
};
