"use client";

import { MessageCircle, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Botao } from "@/components/ui/botao";
import { Dialogo } from "@/components/ui/dialogo";
import type { Tables } from "@/lib/supabase/database.types";
import { linkWhatsApp } from "@/lib/whatsapp";
import { FormCliente } from "../painel";

export function EditarCliente({ cliente }: { cliente: Tables<"clientes"> }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const wa = linkWhatsApp(cliente.telefone);
  return (
    <div className="flex flex-wrap gap-2">
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg bg-[#1f7a4d] px-4 text-sm font-semibold text-white">
          <MessageCircle size={17} aria-hidden /> Conversar
        </a>
      )}
      <Botao variante="secundario" className="h-11" onClick={() => setAberto(true)}>
        <Pencil size={16} aria-hidden /> Editar
      </Botao>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="Editar cliente" largura="sm:max-w-2xl">
        {aberto && (
          <FormCliente
            cliente={cliente}
            aoTerminar={() => {
              setAberto(false);
              router.refresh();
            }}
          />
        )}
      </Dialogo>
    </div>
  );
}
