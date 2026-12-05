import { Shirt } from "lucide-react";

/** Foto pequena da peça (ou um ícone quando não há foto). */
export function Miniatura({ src, nome, tamanho = 40 }: { src: string | null; nome: string; tamanho?: number }) {
  if (!src)
    return (
      <span className="flex shrink-0 items-center justify-center rounded-lg border border-linha bg-creme text-texto-suave" style={{ width: tamanho, height: tamanho * 1.2 }} aria-hidden>
        <Shirt size={tamanho * 0.45} strokeWidth={1.4} />
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL assinada e temporária do Storage privado
    <img src={src} alt={nome} loading="lazy" className="shrink-0 rounded-lg border border-linha object-cover" style={{ width: tamanho, height: tamanho * 1.2 }} />
  );
}
