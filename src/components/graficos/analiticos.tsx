"use client";

/**
 * Gráficos interativos do dashboard (SVG feito à mão, sem biblioteca): rosca, colunas agrupadas,
 * colunas simples e linha. Toque ou passe o mouse numa marca para ver o valor; o número também fica
 * escrito na legenda ou no rótulo, então a cor nunca é a única forma de ler o dado.
 * Cores: --serie-1…6 em ordem fixa (a mesma entidade mantém a cor), "Outros" em neutro.
 */
import { useState, type ReactNode } from "react";

export const CORES_SERIES = ["var(--serie-1)", "var(--serie-2)", "var(--serie-3)", "var(--serie-4)", "var(--serie-5)", "var(--serie-6)"];
const corDaFatia = (chave: string, k: number) => (chave === "outros" ? "var(--serie-outros)" : CORES_SERIES[k % CORES_SERIES.length]!);
const pct = (v: number, total: number) => (total > 0 ? `${((v / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—");

function Dica({ children, x }: { children: ReactNode; x: number }) {
  // x em % da largura; a dica nunca sai do cartão
  const left = Math.min(Math.max(x, 18), 82);
  return (
    <div className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-linha bg-papel px-3 py-2 text-xs shadow-lg" style={{ left: `${left}%` }} role="status">
      {children}
    </div>
  );
}

export interface FatiaGrafico {
  chave: string;
  nome: string;
  valor: number;
  detalhe?: string;
}

/** Rosca com legenda: nome, valor e percentual de cada fatia. Toque na fatia ou na linha da legenda. */
export function Rosca({ fatias, formatar, rotuloTotal = "Total" }: { fatias: readonly FatiaGrafico[]; formatar: (v: number) => string; rotuloTotal?: string }) {
  const [ativa, setAtiva] = useState<number | null>(null);
  const total = fatias.reduce((t, f) => t + f.valor, 0);
  if (fatias.length === 0 || total <= 0) return null;
  const R = 42;
  const C = 2 * Math.PI * R;
  const vao = fatias.length > 1 ? 1.2 : 0; // espaço entre fatias (em unidades do círculo)
  // Início de cada fatia (soma das anteriores), calculado antes do JSX
  const inicios = fatias.map((_, k) => fatias.slice(0, k).reduce((t, x) => t + (x.valor / total) * C, 0));
  const f = ativa !== null ? fatias[ativa] : null;
  return (
    <div className="grid items-center gap-5 px-5 py-5 sm:grid-cols-[minmax(0,13rem)_1fr]">
      <div className="relative mx-auto aspect-square w-full max-w-52">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={fatias.map((x) => `${x.nome}: ${formatar(x.valor)} (${pct(x.valor, total)})`).join("; ")}>
          <circle cx={50} cy={50} r={R} fill="none" stroke="var(--creme)" strokeWidth={12} />
          {fatias.map((x, k) => {
            const comp = (x.valor / total) * C;
            const traco = Math.max(comp - vao, 0.4);
            const desloc = -inicios[k]!;
            return (
              <circle
                key={x.chave}
                cx={50}
                cy={50}
                r={R}
                fill="none"
                stroke={corDaFatia(x.chave, k)}
                strokeWidth={ativa === k ? 15 : 12}
                strokeDasharray={`${traco} ${C - traco}`}
                strokeDashoffset={desloc}
                className="cursor-pointer transition-[stroke-width] duration-200"
                onPointerEnter={() => setAtiva(k)}
                onPointerLeave={() => setAtiva(null)}
                onClick={() => setAtiva((a) => (a === k ? null : k))}
              >
                <title>{`${x.nome}: ${formatar(x.valor)} (${pct(x.valor, total)})`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="line-clamp-2 text-[0.7rem] leading-tight text-texto-suave">{f ? f.nome : rotuloTotal}</span>
          <span className="numeros font-serif text-lg font-semibold leading-tight text-marrom">{formatar(f ? f.valor : total)}</span>
          {f && <span className="numeros text-xs text-texto-suave">{pct(f.valor, total)}</span>}
        </div>
      </div>
      <ul className="space-y-1">
        {fatias.map((x, k) => (
          <li key={x.chave}>
            <button
              type="button"
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm transition-colors ${ativa === k ? "bg-calculado" : "hover:bg-calculado/60"}`}
              onClick={() => setAtiva((a) => (a === k ? null : k))}
              onPointerEnter={() => setAtiva(k)}
              onPointerLeave={() => setAtiva(null)}
            >
              <span className="size-3 shrink-0 rounded-sm" style={{ background: corDaFatia(x.chave, k) }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-texto">{x.nome}</span>
                {x.detalhe && <span className="block text-xs text-texto-suave">{x.detalhe}</span>}
              </span>
              <span className="numeros shrink-0 text-right">
                <span className="block font-semibold text-marrom">{formatar(x.valor)}</span>
                <span className="block text-xs text-texto-suave">{pct(x.valor, total)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface GrupoColunas {
  chave: string;
  rotulo: string;
  valores: readonly number[];
  /** Marca o grupo como estimado/projetado (desenhado com contorno tracejado). */
  estimado?: boolean;
}

/**
 * Colunas agrupadas com linha do zero (aceita negativos). Uma série por cor, legenda sempre visível.
 * `tipos` diz, por série, se o valor é realizado ou estimado (aparece na legenda e na dica).
 */
export function ColunasAgrupadas({
  grupos,
  series,
  formatar,
  formatarEixo = formatar,
  altura = 220,
}: {
  grupos: readonly GrupoColunas[];
  series: readonly { nome: string; estimado?: boolean; cor?: string }[];
  formatar: (v: number) => string;
  formatarEixo?: (v: number) => string;
  altura?: number;
}) {
  const [ativo, setAtivo] = useState<number | null>(null);
  if (grupos.length === 0) return null;
  const valores = grupos.flatMap((g) => g.valores);
  const max = Math.max(...valores, 0);
  const min = Math.min(...valores, 0);
  const amplitude = max - min || 1;
  const W = 100;
  const H = altura;
  const topo = 6;
  const base = H - 2;
  const y = (v: number) => topo + ((max - v) / amplitude) * (base - topo);
  const zero = y(0);
  const passo = W / grupos.length;
  const ocupado = passo * 0.78;
  const larg = ocupado / series.length;
  const cor = (k: number) => series[k]?.cor ?? CORES_SERIES[k % CORES_SERIES.length]!;
  return (
    <div className="px-5 py-4">
      <Legenda itens={series.map((s, k) => ({ nome: s.nome + (s.estimado ? " (estimado)" : ""), cor: cor(k) }))} />
      <div className="relative mt-3">
        {ativo !== null && (
          <Dica x={(ativo + 0.5) * passo}>
            <p className="mb-1 font-semibold text-marrom">{grupos[ativo]!.rotulo}</p>
            {series.map((s, k) => (
              <p key={s.nome} className="numeros flex items-center gap-2 text-texto">
                <span className="size-2.5 rounded-sm" style={{ background: cor(k) }} aria-hidden />
                <span className="text-texto-suave">{s.nome}</span>
                <span className="ml-auto pl-3 font-semibold">{formatar(grupos[ativo]!.valores[k] ?? 0)}</span>
              </p>
            ))}
          </Dica>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height: `${altura}px` }} role="img" aria-label="Gráfico de colunas agrupadas">
          {[max, max / 2, min < 0 ? min : null].filter((v): v is number => v !== null && v !== 0).map((v) => (
            <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="var(--linha)" strokeWidth={0.5} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={0} x2={W} y1={zero} y2={zero} stroke="var(--texto-suave)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
          {grupos.map((g, gi) => (
            <g key={g.chave} opacity={ativo === null || ativo === gi ? 1 : 0.45} className="transition-opacity duration-200">
              {g.valores.map((v, k) => {
                const x = gi * passo + (passo - ocupado) / 2 + k * larg;
                const topoBarra = Math.min(y(v), zero);
                const h = Math.max(Math.abs(y(v) - zero), v !== 0 ? 1 : 0);
                return <rect key={k} x={x + larg * 0.08} y={topoBarra} width={larg * 0.84} height={h} rx={0.6} fill={cor(k)} />;
              })}
              <rect
                x={gi * passo}
                y={0}
                width={passo}
                height={H}
                fill="transparent"
                className="cursor-pointer"
                onPointerEnter={() => setAtivo(gi)}
                onPointerLeave={() => setAtivo(null)}
                onClick={() => setAtivo((a) => (a === gi ? null : gi))}
              >
                <title>{`${g.rotulo}: ${series.map((s, k) => `${s.nome} ${formatar(g.valores[k] ?? 0)}`).join(", ")}`}</title>
              </rect>
            </g>
          ))}
        </svg>
        <div className="mt-1 flex text-[0.7rem] text-texto-suave">
          {grupos.map((g) => (
            <span key={g.chave} className="numeros flex-1 truncate text-center">
              {g.rotulo}
            </span>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[0.65rem] text-texto-suave">
          <span>Escala: {formatarEixo(min)}</span>
          <span>{formatarEixo(max)}</span>
        </div>
      </div>
    </div>
  );
}

/** Colunas de uma série, com o valor escrito em cima (para poucas colunas: tamanhos, dias da semana). */
export function ColunasSimples({
  itens,
  formatar,
  cor = "var(--serie-1)",
  altura = 170,
}: {
  itens: readonly { chave: string; rotulo: string; valor: number; detalhe?: string }[];
  formatar: (v: number) => string;
  cor?: string;
  altura?: number;
}) {
  const [ativo, setAtivo] = useState<number | null>(null);
  if (itens.length === 0) return null;
  const max = Math.max(...itens.map((i) => i.valor), 1);
  return (
    <div className="px-5 py-4">
      <div className="relative">
        {ativo !== null && itens[ativo]!.detalhe && (
          <Dica x={((ativo + 0.5) / itens.length) * 100}>
            <p className="font-semibold text-marrom">{itens[ativo]!.rotulo}</p>
            <p className="numeros text-texto">{itens[ativo]!.detalhe}</p>
          </Dica>
        )}
        <div className="flex items-end gap-1.5" style={{ height: `${altura}px` }}>
          {itens.map((i, k) => (
            <button
              key={i.chave}
              type="button"
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
              onPointerEnter={() => setAtivo(k)}
              onPointerLeave={() => setAtivo(null)}
              onClick={() => setAtivo((a) => (a === k ? null : k))}
              aria-label={`${i.rotulo}: ${formatar(i.valor)}${i.detalhe ? ` (${i.detalhe})` : ""}`}
            >
              <span className={`numeros text-xs font-semibold ${i.valor > 0 ? "text-marrom" : "text-texto-suave"}`}>{formatar(i.valor)}</span>
              <span
                className="w-full max-w-12 rounded-t-[4px] transition-[height,opacity] duration-300"
                style={{ height: `${(i.valor / max) * (altura - 28)}px`, minHeight: i.valor > 0 ? 3 : 0, background: cor, opacity: ativo === null || ativo === k ? 1 : 0.5 }}
              />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5 border-t border-linha pt-1.5 text-[0.7rem] text-texto-suave">
          {itens.map((i) => (
            <span key={i.chave} className="flex-1 truncate text-center">
              {i.rotulo}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Linha com marcadores; ponto sem valor (mês sem venda) quebra a linha em vez de virar zero. */
export function Linha({ pontos, formatar, altura = 170, cor = "var(--serie-2)" }: { pontos: readonly { chave: string; rotulo: string; valor: number | null; detalhe?: string }[]; formatar: (v: number) => string; altura?: number; cor?: string }) {
  const [ativo, setAtivo] = useState<number | null>(null);
  const comValor = pontos.filter((p) => p.valor !== null) as { valor: number }[];
  if (comValor.length === 0) return null;
  const max = Math.max(...comValor.map((p) => p.valor));
  const min = Math.min(...comValor.map((p) => p.valor));
  const folga = (max - min) * 0.15 || max * 0.15 || 1;
  const lo = Math.max(0, min - folga);
  const hi = max + folga;
  const W = 100;
  const H = altura;
  const x = (k: number) => ((k + 0.5) / pontos.length) * W;
  const y = (v: number) => 6 + ((hi - v) / (hi - lo)) * (H - 12);
  const trechos: string[] = [];
  let atual = "";
  pontos.forEach((p, k) => {
    if (p.valor === null) {
      if (atual) trechos.push(atual);
      atual = "";
    } else atual += `${atual ? "L" : "M"}${x(k)},${y(p.valor)}`;
  });
  if (atual) trechos.push(atual);
  return (
    <div className="px-5 py-4">
      <div className="relative">
        {ativo !== null && pontos[ativo]!.valor !== null && (
          <Dica x={x(ativo)}>
            <p className="font-semibold text-marrom">{pontos[ativo]!.rotulo}</p>
            <p className="numeros text-texto">{formatar(pontos[ativo]!.valor!)}</p>
            {pontos[ativo]!.detalhe && <p className="text-texto-suave">{pontos[ativo]!.detalhe}</p>}
          </Dica>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height: `${altura}px` }} role="img" aria-label={pontos.map((p) => `${p.rotulo}: ${p.valor === null ? "sem vendas" : formatar(p.valor)}`).join("; ")}>
          <line x1={0} x2={W} y1={y(max)} y2={y(max)} stroke="var(--linha)" strokeWidth={0.5} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
          <line x1={0} x2={W} y1={y(min)} y2={y(min)} stroke="var(--linha)" strokeWidth={0.5} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
          {trechos.map((d) => (
            <path key={d} d={d} fill="none" stroke={cor} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
          {pontos.map((p, k) => (
            <rect key={p.chave} x={x(k) - W / pontos.length / 2} y={0} width={W / pontos.length} height={H} fill="transparent" className="cursor-pointer" onPointerEnter={() => setAtivo(k)} onPointerLeave={() => setAtivo(null)} onClick={() => setAtivo((a) => (a === k ? null : k))} />
          ))}
        </svg>
        {/* marcadores em HTML: círculos de verdade mesmo com o SVG esticado */}
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: `${altura}px` }}>
          {pontos.map((p, k) =>
            p.valor === null ? null : (
              <span
                key={p.chave}
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform duration-200"
                style={{ left: `${x(k)}%`, top: `${(y(p.valor) / H) * 100}%`, background: "var(--papel)", borderColor: cor, transform: `translate(-50%, -50%) scale(${ativo === k ? 1.5 : 1})` }}
              />
            ),
          )}
        </div>
        <div className="mt-1 flex text-[0.7rem] text-texto-suave">
          {pontos.map((p) => (
            <span key={p.chave} className="numeros flex-1 truncate text-center">
              {p.rotulo}
            </span>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[0.65rem] text-texto-suave">
          <span>Menor: {formatar(min)}</span>
          <span>Maior: {formatar(max)}</span>
        </div>
      </div>
    </div>
  );
}

export function Legenda({ itens }: { itens: readonly { nome: string; cor: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-texto-suave">
      {itens.map((i) => (
        <span key={i.nome} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: i.cor }} aria-hidden />
          {i.nome}
        </span>
      ))}
    </div>
  );
}
