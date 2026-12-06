"use client";

import { ArrowLeft, Minus, Plus, Printer, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CodigoBarras } from "@/components/etiquetas/codigo-barras";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { CLASSE_ENTRADA } from "@/components/ui/campo";
import { formatarMoeda } from "@/lib/formatos";
import { combinaBusca } from "@/lib/texto";

export interface VarianteEtiqueta {
  id: string;
  pecaId: string;
  peca: string;
  rotulo: string;
  sku: string;
  precoCentavos: number | null;
  saldo: number;
}

const MAX = 200;

export function PainelEtiquetas({ variantes, pecaInicial }: { variantes: VarianteEtiqueta[]; pecaInicial: string | null }) {
  const [busca, setBusca] = useState("");
  const [qtd, setQtd] = useState<Record<string, number>>(() => Object.fromEntries(variantes.filter((v) => v.pecaId === pecaInicial).map((v) => [v.id, Math.max(1, v.saldo)])));
  const visiveis = variantes.filter((v) => combinaBusca(busca, [v.peca, v.rotulo, v.sku]));
  const folha = variantes.flatMap((v) => Array.from({ length: qtd[v.id] ?? 0 }, (_, k) => ({ ...v, k })));
  const mudar = (id: string, n: number) => setQtd((q) => ({ ...q, [id]: Math.max(0, Math.min(MAX, n)) }));
  const usarEstoque = () => setQtd((q) => ({ ...q, ...Object.fromEntries(visiveis.map((v) => [v.id, v.saldo])) }));

  return (
    <>
      <CabecalhoPagina
        titulo="Etiquetas"
        voltar={
          <Link href="/estoque" className="inline-flex min-h-9 items-center gap-1 text-sm text-texto-suave hover:text-texto">
            <ArrowLeft size={15} aria-hidden /> Estoque
          </Link>
        }
        descricao="Escolha quantas etiquetas de cada tamanho e cor. O código de barras é o SKU: o leitor do caixa acha a peça na hora da venda."
        acoes={
          <Botao onClick={() => window.print()} disabled={folha.length === 0}>
            <Printer size={16} aria-hidden /> Imprimir {folha.length > 0 ? `${folha.length} etiqueta(s)` : ""}
          </Botao>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <Cartao>
          <div className="flex flex-wrap items-center gap-2 border-b border-linha p-3">
            <label className="relative min-w-0 basis-full sm:basis-auto sm:flex-1">
              <span className="sr-only">Buscar peça</span>
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou SKU" className={`${CLASSE_ENTRADA} pl-9`} />
            </label>
            <Botao variante="secundario" tamanho="sm" onClick={usarEstoque}>
              Uma por peça em estoque
            </Botao>
            {folha.length > 0 && (
              <Botao variante="fantasma" tamanho="sm" onClick={() => setQtd({})}>
                Zerar
              </Botao>
            )}
          </div>
          {visiveis.length === 0 ? (
            <p className="p-4 text-sm text-texto-suave">Nenhuma peça encontrada.</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-linha overflow-y-auto">
              {visiveis.map((v) => {
                const n = qtd[v.id] ?? 0;
                return (
                  <li key={v.id} className={`flex items-center gap-2 px-3 py-2 ${n > 0 ? "bg-creme/50" : ""}`}>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block truncate font-medium">{v.peca}</span>
                      <span className="block truncate text-xs text-texto-suave">{[v.rotulo, v.sku, `${v.saldo} em estoque`].filter(Boolean).join(" · ")}</span>
                    </span>
                    <div className="flex h-11 shrink-0 items-center rounded-lg border border-linha bg-papel">
                      <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label={`Menos etiquetas de ${v.peca} ${v.rotulo}`} onClick={() => mudar(v.id, n - 1)}>
                        <Minus size={15} aria-hidden />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={MAX}
                        value={n}
                        onChange={(e) => mudar(v.id, Number(e.target.value) || 0)}
                        className="numeros w-10 bg-transparent text-center font-semibold outline-none"
                        aria-label={`Etiquetas de ${v.peca} ${v.rotulo}`}
                      />
                      <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label={`Mais etiquetas de ${v.peca} ${v.rotulo}`} onClick={() => mudar(v.id, n + 1)}>
                        <Plus size={15} aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        <Cartao className="overflow-hidden">
          <p className="border-b border-linha px-4 py-2.5 text-xs text-texto-suave">Prévia da folha (A4, 3 por linha). Na impressão, só as etiquetas aparecem.</p>
          {folha.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">Escolha as etiquetas ao lado.</p>
          ) : (
            <div className="area-impressao grid grid-cols-2 gap-2 bg-white p-3 sm:grid-cols-3">
              {folha.map((e) => (
                <div key={`${e.id}-${e.k}`} className="flex break-inside-avoid flex-col items-center gap-0.5 rounded border border-dashed border-neutral-300 px-2 py-1.5 text-center text-black">
                  <p className="w-full truncate text-[0.7rem] font-semibold leading-tight">{e.peca}</p>
                  {e.rotulo && <p className="w-full truncate text-[0.65rem] leading-tight">{e.rotulo}</p>}
                  <CodigoBarras valor={e.sku} className="h-9 w-full" />
                  <p className="font-mono text-[0.6rem] leading-none">{e.sku}</p>
                  {e.precoCentavos !== null && <p className="numeros text-sm font-bold leading-tight">{formatarMoeda(e.precoCentavos)}</p>}
                </div>
              ))}
            </div>
          )}
        </Cartao>
      </div>
    </>
  );
}
