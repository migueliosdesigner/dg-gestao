import { largurasCode128 } from "@/lib/etiquetas/code128";

/** Código de barras Code 128 em SVG (preto no branco, com margem de silêncio de 10 módulos). */
export function CodigoBarras({ valor, altura = 34, className = "" }: { valor: string; altura?: number; className?: string }) {
  const larguras = largurasCode128(valor);
  if (!larguras) return <p className="text-[0.6rem] text-status-prejuizo">Código com acento ou espaço especial: troque o SKU.</p>;
  const total = larguras.reduce((t, l) => t + l, 0) + 20;
  let x = 10;
  const barras: { x: number; w: number }[] = [];
  larguras.forEach((w, i) => {
    if (i % 2 === 0) barras.push({ x, w });
    x += w;
  });
  return (
    <svg viewBox={`0 0 ${total} ${altura}`} preserveAspectRatio="none" className={className} role="img" aria-label={`Código de barras ${valor}`}>
      <rect width={total} height={altura} fill="#fff" />
      {barras.map((b) => (
        <rect key={b.x} x={b.x} y={0} width={b.w} height={altura} fill="#000" />
      ))}
    </svg>
  );
}
