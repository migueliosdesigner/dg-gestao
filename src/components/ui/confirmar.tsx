"use client";

import { useState, type ReactNode } from "react";
import { Botao } from "./botao";
import { Dialogo } from "./dialogo";

/** Botão que pede confirmação antes de executar uma ação destrutiva. */
export function BotaoConfirmar({
  rotulo,
  titulo,
  mensagem,
  confirmar,
  aoConfirmar,
  variante = "perigo",
  tamanho = "sm",
  icone,
}: {
  rotulo: ReactNode;
  titulo: string;
  mensagem: ReactNode;
  confirmar: string;
  aoConfirmar: () => Promise<void> | void;
  variante?: "perigo" | "secundario" | "fantasma";
  tamanho?: "sm" | "md";
  icone?: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  return (
    <>
      <Botao variante={variante} tamanho={tamanho} onClick={() => setAberto(true)}>
        {icone}
        {rotulo}
      </Botao>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo={titulo} largura="sm:max-w-md">
        <div className="text-sm text-texto">{mensagem}</div>
        <div className="mt-5 flex justify-end gap-2">
          <Botao variante="secundario" onClick={() => setAberto(false)}>
            Cancelar
          </Botao>
          <Botao
            variante="perigo"
            carregando={carregando}
            onClick={async () => {
              setCarregando(true);
              try {
                await aoConfirmar();
                setAberto(false);
              } finally {
                setCarregando(false);
              }
            }}
          >
            {confirmar}
          </Botao>
        </div>
      </Dialogo>
    </>
  );
}
