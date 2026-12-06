"use client";

import { ArrowRight, ChevronDown, Lightbulb, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { CLASSE_ENTRADA } from "@/components/ui/campo";
import { buscarAjuda } from "@/lib/ajuda/conteudo";
import { CHAVE_BOAS_VINDAS } from "@/components/comum/boas-vindas";

export function CentralAjuda({ aberto }: { aberto: string | null }) {
  const [termo, setTermo] = useState("");
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(aberto ? [aberto] : []));
  const [guiaReaberto, setGuiaReaberto] = useState(false);
  const topicos = buscarAjuda(termo);

  useEffect(() => {
    if (aberto) document.getElementById(`ajuda-${aberto}`)?.scrollIntoView({ block: "start" });
  }, [aberto]);

  const alternar = (id: string) =>
    setAbertos((a) => {
      const n = new Set(a);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const reabrirGuia = () => {
    localStorage.removeItem(CHAVE_BOAS_VINDAS);
    setGuiaReaberto(true);
  };

  return (
    <>
      <CabecalhoPagina titulo="Ajuda" descricao="Passo a passo curto para cada tarefa da loja. Toque num tema para abrir." />

      <label className="relative mb-4 block">
        <span className="sr-only">Buscar na ajuda</span>
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
        <input
          type="search"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="O que você quer fazer? Ex.: troca, fechar caixa, taxa"
          className={`${CLASSE_ENTRADA} h-12 pl-10`}
        />
      </label>

      {topicos.length === 0 ? (
        <Cartao className="p-6 text-center text-sm text-texto-suave">Nada encontrado para “{termo}”. Tente outra palavra, como venda, estoque ou despesa.</Cartao>
      ) : (
        <ul className="space-y-2">
          {topicos.map((t) => {
            const aberta = abertos.has(t.id) || (termo.trim() !== "" && topicos.length <= 2);
            return (
              <li key={t.id} id={`ajuda-${t.id}`} className="scroll-mt-20">
                <Cartao as="article" className={aberta ? "border-caramelo" : ""}>
                  <button type="button" onClick={() => alternar(t.id)} aria-expanded={aberta} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-marrom">{t.titulo}</span>
                      <span className="block text-xs text-texto-suave">{t.resumo}</span>
                    </span>
                    <ChevronDown size={18} className={`shrink-0 text-texto-suave transition-transform ${aberta ? "rotate-180" : ""}`} aria-hidden />
                  </button>
                  {aberta && (
                    <div className="border-t border-linha px-4 pb-4 pt-3 text-sm">
                      <ol className="space-y-2">
                        {t.passos.map((p, i) => (
                          <li key={p} className="flex gap-3">
                            <span className="numeros flex size-6 shrink-0 items-center justify-center rounded-full bg-creme text-xs font-semibold text-marrom">{i + 1}</span>
                            <span className="pt-0.5">{p}</span>
                          </li>
                        ))}
                      </ol>
                      {t.dicas && t.dicas.length > 0 && (
                        <div className="mt-3 space-y-1.5 rounded-xl bg-creme/60 p-3 text-xs">
                          {t.dicas.map((d) => (
                            <p key={d} className="flex gap-2">
                              <Lightbulb size={14} className="mt-0.5 shrink-0 text-caramelo" aria-hidden />
                              {d}
                            </p>
                          ))}
                        </div>
                      )}
                      <Link href={t.link.href} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-semibold text-marrom underline-offset-4 hover:underline">
                        {t.link.rotulo} <ArrowRight size={15} aria-hidden />
                      </Link>
                    </div>
                  )}
                </Cartao>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-6 text-center text-xs text-texto-suave">
        {guiaReaberto ? (
          <>O guia de primeiros passos vai aparecer de novo no Início.</>
        ) : (
          <button type="button" onClick={reabrirGuia} className="inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:underline">
            <RotateCcw size={13} aria-hidden /> Mostrar de novo o guia de primeiros passos no Início
          </button>
        )}
      </p>
    </>
  );
}
