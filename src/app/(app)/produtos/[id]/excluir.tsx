"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Botao } from "@/components/ui/botao";
import { useNotificar } from "@/components/ui/notificacoes";
import { excluirProduto } from "../acoes";

export function BotaoExcluirProduto({ id, nome }: { id: string; nome: string }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  return (
    <Botao
      variante="perigo"
      carregando={pendente}
      onClick={() => {
        if (!window.confirm(`Excluir "${nome}" de vez? O histórico de preços também será apagado. Se a peça já foi vendida, desative em vez de excluir.`)) return;
        iniciar(async () => {
          const r = await excluirProduto(id);
          if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
          notificar({ tipo: "sucesso", texto: r.mensagem ?? "Excluído." });
          router.replace("/produtos");
        });
      }}
    >
      <Trash2 size={15} aria-hidden /> Excluir
    </Botao>
  );
}
