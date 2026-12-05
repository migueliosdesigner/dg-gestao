"use client";

import { Download } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { gerarCsv, type CelulaCsv } from "@/lib/relatorios/csv";

/** Gera o CSV no próprio navegador com as linhas já mostradas na tela. */
export function BaixarCsv({ nome, linhas }: { nome: string; linhas: CelulaCsv[][] }) {
  function baixar() {
    const blob = new Blob([gerarCsv(linhas)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nome}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  return (
    <Botao variante="secundario" tamanho="sm" onClick={baixar} disabled={linhas.length <= 1}>
      <Download size={15} aria-hidden /> Baixar CSV
    </Botao>
  );
}
