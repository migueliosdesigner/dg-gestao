"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/botao";
import { AreaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import { cancelarPedido } from "../../acoes";

export function CancelarPedido({ id, numero, pecas }: { id: string; numero: number; pecas: number }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [pendente, iniciar] = useTransition();
  return (
    <>
      <Botao variante="perigo" onClick={() => setAberto(true)}>
        <Ban size={16} aria-hidden /> Cancelar pedido
      </Botao>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo={`Cancelar pedido #${numero}`} largura="sm:max-w-md">
        <div className="space-y-4 text-sm">
          <p>
            As {pecas} peça(s) voltam para o estoque como devolução e o pedido sai do faturamento. O pedido continua no histórico, marcado como cancelado. Isso não pode ser desfeito.
          </p>
          <AreaTexto rotulo="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: troca, desistência, lançado errado…" />
          <div className="flex justify-end gap-2">
            <Botao variante="secundario" onClick={() => setAberto(false)}>
              Voltar
            </Botao>
            <Botao
              variante="perigo"
              carregando={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = await cancelarPedido(id, motivo);
                  notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pedido cancelado." } : { tipo: "erro", texto: r.erro });
                  if (r.ok) setAberto(false);
                  router.refresh();
                })
              }
            >
              Confirmar cancelamento
            </Botao>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
