"use client";

import { useEffect, useRef } from "react";
import { useNotificar } from "@/components/ui/notificacoes";
import type { ResultadoAcao } from "@/lib/acoes";

type Impacto = { eventoId: string; afetados: number } | null | undefined;

/** Mostra o aviso de sucesso/erro de uma Server Action e, se houver, o link para o relatório de impacto. */
export function useResultadoAcao(resultado: ResultadoAcao<unknown> | undefined, aoSucesso?: () => void) {
  const notificar = useNotificar();
  const anterior = useRef(resultado);
  useEffect(() => {
    if (!resultado || resultado === anterior.current) return;
    anterior.current = resultado;
    if (!resultado.ok) {
      if (!resultado.campos) notificar({ tipo: "erro", texto: resultado.erro });
      return;
    }
    if (!resultado.mensagem) return;
    notificarSucesso(notificar, resultado.mensagem, resultado.dados as Impacto);
    aoSucesso?.();
  }, [resultado, notificar, aoSucesso]);
}

export function notificarSucesso(notificar: ReturnType<typeof useNotificar>, mensagem: string, impacto?: Impacto) {
  if (impacto && typeof impacto === "object" && "eventoId" in impacto) {
    notificar({
      tipo: "sucesso",
      texto: `${mensagem} ${impacto.afetados} ${impacto.afetados === 1 ? "produto teve" : "produtos tiveram"} o preço sugerido alterado. Nenhum preço foi mudado.`,
      link: { href: `/reajustes/${impacto.eventoId}`, rotulo: "Revisar reajuste" },
    });
  } else {
    notificar({ tipo: "sucesso", texto: mensagem });
  }
}
