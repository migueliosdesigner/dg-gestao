"use client";

import { ArrowRight, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { BadgeStatus } from "@/components/ui/badge-status";
import { Botao } from "@/components/ui/botao";
import { CLASSE_ENTRADA, centavosParaTexto } from "@/components/ui/campo";
import { montarContextoLoja, precificarProduto, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda } from "@/lib/formatos";
import { reaisParaCentavos } from "@/lib/formatos";
import type { ProdutoRecalculo } from "@/lib/recalculo";

export interface LinhaAprovacao {
  produto: ProdutoRecalculo;
  proposto: number | null;
  aviso?: string | null;
  /** Informação extra abaixo do nome (ex.: sugerido antes → depois). */
  detalhe?: string;
}

export interface ItemAprovado {
  produto_id: string;
  preco_novo_centavos: number;
  preco_esperado_centavos: number | null;
}

interface Props {
  linhas: LinhaAprovacao[];
  entradas: ContextoLojaEntrada;
  aoAprovar: (itens: ItemAprovado[]) => void;
  aprovando?: boolean;
  acoesExtras?: React.ReactNode;
  /** Já deixar marcadas as linhas em que o preço cai (só quando a regra é reduzir). Padrão: só aumentos. */
  marcarReducoes?: boolean;
}

/**
 * Tabela de aprovação de preços: a proprietária marca, edita o preço novo e aprova.
 * Status e lucro são recalculados ao vivo para o preço digitado.
 */
export function TabelaAprovacao({ linhas, entradas, aoAprovar, aprovando, acoesExtras, marcarReducoes = false }: Props) {
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const [estado, setEstado] = useState<Record<string, { marcado: boolean; texto: string }>>(() =>
    Object.fromEntries(
      linhas.map((l) => [
        l.produto.id,
        {
          marcado:
            l.proposto !== null &&
            l.proposto !== l.produto.precoPraticadoCentavos &&
            (marcarReducoes || l.produto.precoPraticadoCentavos === null || l.proposto > l.produto.precoPraticadoCentavos),
          texto: centavosParaTexto(l.proposto),
        },
      ]),
    ),
  );

  const calculadas = linhas.map((l) => {
    const e = estado[l.produto.id] ?? { marcado: false, texto: "" };
    const novo = e.texto.trim() === "" ? null : reaisParaCentavos(e.texto);
    const valido = novo !== null && novo > 0;
    const atual = precificarProduto(l.produto, ctx);
    const depois = valido ? precificarProduto({ ...l.produto, precoPraticadoCentavos: novo }, ctx) : null;
    return { l, e, novo: valido ? novo : null, atual, depois, igual: valido && novo === l.produto.precoPraticadoCentavos };
  });
  const marcadas = calculadas.filter((c) => c.e.marcado && c.novo !== null && !c.igual);
  const invalidas = calculadas.filter((c) => c.e.marcado && c.novo === null).length;
  const todas = calculadas.filter((c) => c.novo !== null && !c.igual);
  const todasMarcadas = todas.length > 0 && todas.every((c) => c.e.marcado);

  const mudar = (id: string, parcial: Partial<{ marcado: boolean; texto: string }>) => setEstado((s) => ({ ...s, [id]: { ...(s[id] ?? { marcado: false, texto: "" }), ...parcial } }));
  const marcarTodas = () => setEstado((s) => Object.fromEntries(Object.entries(s).map(([id, v]) => [id, { ...v, marcado: !todasMarcadas && todas.some((c) => c.l.produto.id === id) }])));

  const aprovar = () => {
    if (marcadas.length === 0) return;
    const resumo = marcadas.length === 1 ? `o preço de "${marcadas[0]!.l.produto.nome}"` : `${marcadas.length} preços`;
    if (!window.confirm(`Aprovar ${resumo}? O preço praticado será alterado e o histórico guarda o valor anterior.`)) return;
    aoAprovar(marcadas.map((c) => ({ produto_id: c.l.produto.id, preco_novo_centavos: c.novo!, preco_esperado_centavos: c.l.produto.precoPraticadoCentavos })));
  };

  if (linhas.length === 0) return <p className="p-8 text-center text-sm text-texto-suave">Nenhum produto para revisar.</p>;

  return (
    <div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-[0.68rem] font-semibold uppercase tracking-wide text-texto-suave">
              <th className="w-10 border-b border-linha bg-creme/60 px-3 py-2.5">
                <input type="checkbox" checked={todasMarcadas} onChange={marcarTodas} aria-label="Marcar todas" className="size-4 accent-marrom" />
              </th>
              <th className="border-b border-linha bg-creme/60 px-3 py-2.5">Produto</th>
              <th className="border-b border-linha bg-creme/60 px-3 py-2.5 text-right">Preço atual</th>
              <th className="border-b border-linha bg-creme/60 px-3 py-2.5 text-right">Preço novo</th>
              <th className="border-b border-linha bg-creme/60 px-3 py-2.5 text-right">Lucro/peça</th>
              <th className="border-b border-linha bg-creme/60 px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {calculadas.map(({ l, e, novo, atual, depois, igual }) => (
              <tr key={l.produto.id} className={`border-b border-linha last:border-0 ${e.marcado ? "bg-caramelo/10" : ""}`}>
                <td className="px-3 py-2">
                  <input type="checkbox" checked={e.marcado} disabled={novo === null || igual} onChange={(ev) => mudar(l.produto.id, { marcado: ev.target.checked })} aria-label={`Aprovar ${l.produto.nome}`} className="size-4 accent-marrom" />
                </td>
                <td className="px-3 py-2">
                  <p className="font-semibold">{l.produto.nome}</p>
                  <p className="text-xs text-texto-suave">
                    {l.produto.sku}
                    {l.detalhe && ` · ${l.detalhe}`}
                  </p>
                  {l.aviso && <p className="text-xs text-status-abaixo">{l.aviso}</p>}
                  {novo !== null && l.produto.precoPraticadoCentavos !== null && novo < l.produto.precoPraticadoCentavos && <p className="text-xs font-semibold text-status-abaixo">↓ Redução de preço</p>}
                </td>
                <td className="numeros px-3 py-2 text-right text-texto-suave">{formatarMoeda(l.produto.precoPraticadoCentavos)}</td>
                <td className="px-3 py-2 text-right">
                  <input
                    value={e.texto}
                    inputMode="decimal"
                    aria-label={`Preço novo de ${l.produto.nome}`}
                    onChange={(ev) => mudar(l.produto.id, { texto: ev.target.value, marcado: true })}
                    onBlur={() => {
                      const c = reaisParaCentavos(e.texto);
                      if (c !== null) mudar(l.produto.id, { texto: centavosParaTexto(c) });
                    }}
                    className={`${CLASSE_ENTRADA} ml-auto h-8 w-28 px-2 text-right`}
                  />
                </td>
                <td className="numeros whitespace-nowrap px-3 py-2 text-right">
                  <span className="text-texto-suave">{formatarMoeda(atual.centavos.lucroEstimado)}</span>
                  <ArrowRight size={11} className="mx-1 inline text-texto-suave" aria-hidden />
                  <strong className={(depois?.centavos.lucroEstimado ?? 0) < 0 ? "text-status-prejuizo" : ""}>{formatarMoeda(depois?.centavos.lucroEstimado ?? null)}</strong>
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <BadgeStatus status={atual.status} />
                    {depois && depois.status !== atual.status && (
                      <>
                        <ArrowRight size={11} className="text-texto-suave" aria-hidden />
                        <BadgeStatus status={depois.status} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-linha md:hidden">
        {calculadas.map(({ l, e, novo, atual, depois, igual }) => (
          <li key={l.produto.id} className={`flex gap-3 p-3 ${e.marcado ? "bg-caramelo/10" : ""}`}>
            <input type="checkbox" checked={e.marcado} disabled={novo === null || igual} onChange={(ev) => mudar(l.produto.id, { marcado: ev.target.checked })} aria-label={`Aprovar ${l.produto.nome}`} className="mt-1 size-4 shrink-0 accent-marrom" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-semibold">{l.produto.nome}</p>
              <p className="text-xs text-texto-suave">
                {l.produto.sku}
                {l.detalhe && ` · ${l.detalhe}`}
              </p>
              {l.aviso && <p className="text-xs text-status-abaixo">{l.aviso}</p>}
              <div className="flex items-center gap-2 text-sm">
                <span className="numeros text-texto-suave">{formatarMoeda(l.produto.precoPraticadoCentavos)}</span>
                <ArrowRight size={12} className="text-texto-suave" aria-hidden />
                <input value={e.texto} inputMode="decimal" aria-label={`Preço novo de ${l.produto.nome}`} onChange={(ev) => mudar(l.produto.id, { texto: ev.target.value, marcado: true })} className={`${CLASSE_ENTRADA} h-8 w-28 px-2 text-right`} />
              </div>
              <p className="text-xs">
                Lucro {formatarMoeda(atual.centavos.lucroEstimado)} → <strong>{formatarMoeda(depois?.centavos.lucroEstimado ?? null)}</strong>
              </p>
              <BadgeStatus status={depois?.status ?? atual.status} />
            </div>
          </li>
        ))}
      </ul>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-linha bg-papel/95 px-4 py-3 backdrop-blur">
        <p className="text-sm">
          <strong>{marcadas.length}</strong> {marcadas.length === 1 ? "preço marcado" : "preços marcados"}
          {invalidas > 0 && <span className="text-erro"> · {invalidas} com valor inválido</span>}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          {acoesExtras}
          <Botao onClick={aprovar} disabled={marcadas.length === 0 || invalidas > 0} carregando={aprovando}>
            <Check size={16} aria-hidden /> Aprovar {marcadas.length > 0 ? marcadas.length : ""}
          </Botao>
        </div>
      </div>
    </div>
  );
}
