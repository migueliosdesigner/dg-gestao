/**
 * Gráficos feitos à mão (HTML/SVG, sem biblioteca). Cada barra mostra o valor exato ao passar o mouse
 * ou tocar (title), e o número fica sempre escrito ao lado: o gráfico nunca é a única forma de ler o dado.
 */
import Link from "next/link";

export interface ItemBarra {
  chave: string;
  rotulo: string;
  valor: number;
  detalhe?: string;
  href?: string;
}

/** Barras horizontais (formas de pagamento, canais, despesas por categoria, rankings). */
export function BarrasHorizontais({ itens, formatar, cor = "bg-caramelo", vazio = "Sem dados no período." }: { itens: readonly ItemBarra[]; formatar: (v: number) => string; cor?: string; vazio?: string }) {
  if (itens.length === 0) return <p className="px-5 py-6 text-sm text-texto-suave">{vazio}</p>;
  const max = Math.max(...itens.map((i) => Math.abs(i.valor)), 1);
  return (
    <ul className="space-y-3 px-5 py-4">
      {itens.map((i) => {
        const largura = `${Math.max(2, (Math.abs(i.valor) / max) * 100)}%`;
        const conteudo = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-texto">{i.rotulo}</span>
              <span className={`numeros shrink-0 font-semibold ${i.valor < 0 ? "text-status-prejuizo" : "text-marrom"}`}>{formatar(i.valor)}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-creme" title={`${i.rotulo}: ${formatar(i.valor)}`}>
              <div className={`h-full rounded-full ${i.valor < 0 ? "bg-status-prejuizo" : cor}`} style={{ width: largura }} />
            </div>
            {i.detalhe && <p className="mt-0.5 text-xs text-texto-suave">{i.detalhe}</p>}
          </>
        );
        return <li key={i.chave}>{i.href ? <Link href={i.href} className="block rounded-lg hover:bg-calculado/60">{conteudo}</Link> : conteudo}</li>;
      })}
    </ul>
  );
}

export interface Coluna {
  chave: string;
  /** Rótulo curto embaixo da coluna (pode ficar vazio para não amontoar). */
  rotulo: string;
  /** Texto completo no title. */
  titulo: string;
  valor: number;
  /** Valor secundário (ex.: resultado), desenhado como marcador; pode ser negativo. */
  secundario?: number;
}

/**
 * Colunas verticais em SVG com linha do zero (aceita valores negativos no secundário).
 * `legenda` explica as duas séries.
 */
export function Colunas({ colunas, formatar, legenda, altura = 180 }: { colunas: readonly Coluna[]; formatar: (v: number) => string; legenda?: [string, string?]; altura?: number }) {
  if (colunas.length === 0) return <p className="px-5 py-6 text-sm text-texto-suave">Sem dados no período.</p>;
  const valores = colunas.flatMap((c) => [c.valor, c.secundario ?? 0]);
  const max = Math.max(...valores, 1);
  const min = Math.min(...valores, 0);
  const W = 100;
  const H = altura;
  const topo = 8;
  const base = H - 4;
  const escala = (v: number) => topo + ((max - v) / (max - min)) * (base - topo);
  const zero = escala(0);
  const passo = W / colunas.length;
  const larg = passo * 0.62;
  const temSecundario = colunas.some((c) => c.secundario !== undefined);
  return (
    <div className="px-5 py-4">
      {legenda && (
        <div className="mb-2 flex flex-wrap gap-4 text-xs text-texto-suave">
          <span className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm bg-caramelo" />{legenda[0]}</span>
          {legenda[1] && temSecundario && <span className="flex items-center gap-1.5"><span className="inline-block h-0.5 w-3 bg-marrom" />{legenda[1]}</span>}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full overflow-visible" role="img" aria-label={legenda?.[0] ?? "Gráfico de colunas"}>
        <line x1={0} x2={W} y1={zero} y2={zero} stroke="var(--linha)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        {colunas.map((c, k) => {
          const x = k * passo + (passo - larg) / 2;
          const y = Math.min(escala(c.valor), zero);
          const h = Math.max(Math.abs(escala(c.valor) - zero), c.valor !== 0 ? 0.8 : 0);
          return (
            <g key={c.chave}>
              <title>{c.titulo}</title>
              <rect x={k * passo} y={0} width={passo} height={H} fill="transparent" />
              <rect x={x} y={y} width={larg} height={h} rx={0.8} fill="var(--caramelo)" />
              {c.secundario !== undefined && (
                <line x1={x - larg * 0.1} x2={x + larg * 1.1} y1={escala(c.secundario)} y2={escala(c.secundario)} stroke={c.secundario < 0 ? "var(--status-prejuizo)" : "var(--marrom)"} strokeWidth={2} vectorEffect="non-scaling-stroke" />
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex text-[0.65rem] text-texto-suave">
        {colunas.map((c) => (
          <span key={c.chave} className="numeros flex-1 truncate text-center">{c.rotulo}</span>
        ))}
      </div>
      <p className="sr-only">{colunas.map((c) => `${c.titulo}`).join("; ")}</p>
      <div className="mt-2 flex justify-between text-[0.65rem] text-texto-suave">
        <span>Mínimo: {formatar(Math.min(...colunas.map((c) => c.valor)))}</span>
        <span>Máximo: {formatar(Math.max(...colunas.map((c) => c.valor)))}</span>
      </div>
    </div>
  );
}

/** Barra de progresso com marcador opcional (ex.: projeção). */
export function Progresso({ valor, marcador, cor = "bg-caramelo", rotulo }: { valor: number; marcador?: number | null; cor?: string; rotulo: string }) {
  const pct = Math.max(0, Math.min(1, valor)) * 100;
  return (
    <div className="relative h-3 rounded-full bg-creme" role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valor * 100)}>
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${pct}%` }} />
      {marcador !== undefined && marcador !== null && (
        <div className="absolute -top-1 h-5 w-0.5 bg-marrom" style={{ left: `${Math.max(0, Math.min(1, marcador)) * 100}%` }} title="Projeção para o fim do mês" />
      )}
    </div>
  );
}
