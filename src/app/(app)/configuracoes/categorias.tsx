"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/botao";
import { CLASSE_ENTRADA } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import { excluirCategoria, salvarCategoria } from "./acoes";

const CORES = ["#3E2016", "#C9A27E", "#8A5A44", "#4F7A4A", "#2F6B6B", "#C08A2E", "#A23B2A", "#7A6458"];

export function ListaCategorias({ tipo, titulo, categorias }: { tipo: "produto" | "despesa" | "tarefa"; titulo: string; categorias: LinhaCategoria[] }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [editando, setEditando] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState(CORES[1]!);

  function salvar(id: string | null) {
    iniciar(async () => {
      const r = await salvarCategoria({ id, tipo, nome, cor });
      if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
      notificar({ tipo: "sucesso", texto: r.mensagem ?? "Salvo." });
      setEditando(null);
      setNome("");
      router.refresh();
    });
  }

  function excluir(c: LinhaCategoria) {
    if (!window.confirm(`Excluir a categoria "${c.nome}"? Os cadastros que a usam ficam sem categoria.`)) return;
    iniciar(async () => {
      const r = await excluirCategoria(c.id);
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Excluída." } : { tipo: "erro", texto: r.erro });
      router.refresh();
    });
  }

  const formulario = (id: string | null) => (
    <div className="flex flex-wrap items-center gap-2">
      <input
        className={`${CLASSE_ENTRADA} w-44 flex-1`}
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        placeholder="Nome da categoria"
        aria-label="Nome da categoria"
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            salvar(id);
          }
          if (e.key === "Escape") setEditando(null);
        }}
      />
      <div className="flex gap-1" role="radiogroup" aria-label="Cor">
        {CORES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={cor === c}
            aria-label={`Cor ${c}`}
            onClick={() => setCor(c)}
            className={`size-6 rounded-full border-2 ${cor === c ? "border-texto" : "border-transparent"}`}
            style={{ background: c }}
          />
        ))}
      </div>
      <Botao tamanho="sm" onClick={() => salvar(id)} carregando={pendente} aria-label="Salvar categoria">
        <Check size={14} aria-hidden />
      </Botao>
      <Botao tamanho="sm" variante="fantasma" onClick={() => setEditando(null)} aria-label="Cancelar">
        <X size={14} aria-hidden />
      </Botao>
    </div>
  );

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-texto">{titulo}</h3>
        {editando !== "nova" && (
          <Botao
            tamanho="sm"
            variante="secundario"
            onClick={() => {
              setEditando("nova");
              setNome("");
              setCor(CORES[1]!);
            }}
          >
            <Plus size={14} aria-hidden /> Nova
          </Botao>
        )}
      </div>
      <ul className="divide-y divide-linha rounded-xl border border-linha">
        {editando === "nova" && <li className="p-2.5">{formulario(null)}</li>}
        {categorias.length === 0 && editando !== "nova" && <li className="p-3 text-xs text-texto-suave">Nenhuma categoria ainda.</li>}
        {categorias.map((c) => (
          <li key={c.id} className="flex items-center gap-2 p-2.5">
            {editando === c.id ? (
              formulario(c.id)
            ) : (
              <>
                <span className="size-3 shrink-0 rounded-full" style={{ background: c.cor ?? "#C9A27E" }} aria-hidden />
                <span className="flex-1 text-sm">{c.nome}</span>
                <button
                  type="button"
                  className="rounded p-1 text-texto-suave hover:text-texto"
                  aria-label={`Editar ${c.nome}`}
                  onClick={() => {
                    setEditando(c.id);
                    setNome(c.nome);
                    setCor(c.cor ?? CORES[1]!);
                  }}
                >
                  <Pencil size={14} aria-hidden />
                </button>
                <button type="button" className="rounded p-1 text-texto-suave hover:text-status-prejuizo" aria-label={`Excluir ${c.nome}`} onClick={() => excluir(c)}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
