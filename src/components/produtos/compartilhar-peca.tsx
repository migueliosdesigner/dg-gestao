"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Botao } from "@/components/ui/botao";
import { linkWhatsAppSemNumero } from "@/lib/whatsapp";

/**
 * Divulga a peça: no celular abre o menu de compartilhar (com a foto, quando dá);
 * no computador, abre o WhatsApp com o texto para escolher o contato. Nada é enviado sozinho.
 */
export function CompartilharPeca({ texto, fotoUrl, nome }: { texto: string; fotoUrl: string | null; nome: string }) {
  const [abrindo, setAbrindo] = useState(false);
  const compartilhar = async () => {
    if (typeof navigator.share !== "function") {
      window.open(linkWhatsAppSemNumero(texto), "_blank", "noopener,noreferrer");
      return;
    }
    setAbrindo(true);
    try {
      let files: File[] = [];
      if (fotoUrl) {
        try {
          const blob = await (await fetch(fotoUrl)).blob();
          const arquivo = new File([blob], `${nome.replace(/[^\w-]+/g, "-").toLowerCase() || "peca"}.jpg`, { type: blob.type || "image/jpeg" });
          if (navigator.canShare?.({ files: [arquivo] })) files = [arquivo];
        } catch {
          // sem a foto: compartilha só o texto
        }
      }
      await navigator.share(files.length ? { text: texto, files } : { text: texto });
    } catch {
      // cancelado pela pessoa
    } finally {
      setAbrindo(false);
    }
  };
  return (
    <Botao variante="secundario" onClick={compartilhar} carregando={abrindo}>
      <Share2 size={16} aria-hidden /> Divulgar
    </Botao>
  );
}
