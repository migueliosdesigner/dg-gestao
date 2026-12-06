"use client";

import { Camera, ChevronLeft, ChevronRight, ImagePlus, Star, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

export const LIMITE_FOTOS = 8;
const TAMANHO_MAXIMO_ENTRADA = 25 * 1024 * 1024; // foto do celular antes de reduzir
const LADO_MAXIMO = 1600;

/** Foto já salva (caminho no Storage) ou nova (arquivo preparado, ainda não enviado). */
export type FotoEditor = { tipo: "salva"; caminho: string; previa: string } | { tipo: "nova"; chave: string; blob: Blob; previa: string };

/** Reduz a foto para no máximo 1600 px e converte para WebP (Safari antigo: JPEG). Mantém cores e corrige a rotação da câmera. */
export async function prepararFoto(arquivo: File): Promise<Blob> {
  if (!arquivo.type.startsWith("image/")) throw new Error("O arquivo não é uma imagem");
  if (arquivo.size > TAMANHO_MAXIMO_ENTRADA) throw new Error("A foto passa de 25 MB");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Formato de foto não suportado neste aparelho (use JPG, PNG ou WebP)");
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a foto");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const gerar = (tipo: string, q: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, q));
  const webp = await gerar("image/webp", 0.86);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await gerar("image/jpeg", 0.88);
  if (!jpeg) throw new Error("Não foi possível converter a foto");
  return jpeg;
}

/**
 * Envia as fotos novas para o Storage (pasta da dona) e devolve os caminhos na ordem da lista.
 * Se alguma falhar, apaga as que já tinham subido nesta chamada: não ficam arquivos soltos.
 */
export async function enviarFotos(uid: string, fotos: FotoEditor[], aoProgresso?: (enviadas: number, total: number) => void): Promise<{ caminhos: string[]; enviadas: string[] }> {
  const storage = criarClienteNavegador().storage.from("produtos");
  const novas = fotos.filter((f) => f.tipo === "nova");
  const enviadas: string[] = [];
  const caminhos: string[] = [];
  try {
    for (const f of fotos) {
      if (f.tipo === "salva") {
        caminhos.push(f.caminho);
        continue;
      }
      const ext = f.blob.type === "image/webp" ? "webp" : "jpg";
      const caminho = `${uid}/${crypto.randomUUID()}.${ext}`;
      let erro: unknown = null;
      for (let tentativa = 0; tentativa < 2; tentativa++) {
        const { error } = await storage.upload(caminho, f.blob, { contentType: f.blob.type, upsert: false });
        erro = error;
        if (!error) break;
      }
      if (erro) throw erro;
      enviadas.push(caminho);
      caminhos.push(caminho);
      aoProgresso?.(enviadas.length, novas.length);
    }
  } catch (e) {
    if (enviadas.length) await storage.remove(enviadas);
    throw e;
  }
  return { caminhos, enviadas };
}

/** Apaga arquivos que subiram mas não chegaram a ser salvos no cadastro. */
export async function apagarFotos(caminhos: string[]) {
  if (caminhos.length) await criarClienteNavegador().storage.from("produtos").remove(caminhos);
}

/** Grade de fotos com câmera, galeria (várias de uma vez), prévia, foto principal, ordem e remoção. */
export function EditorFotos({ fotos, aoMudar, aoErro, desabilitado }: { fotos: FotoEditor[]; aoMudar: (f: FotoEditor[]) => void; aoErro: (msg: string) => void; desabilitado?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const atuais = useRef(fotos);
  useEffect(() => {
    atuais.current = fotos;
  }, [fotos]);

  // Libera da memória as prévias locais quando a tela fecha
  useEffect(() => () => atuais.current.forEach((f) => f.tipo === "nova" && URL.revokeObjectURL(f.previa)), []);

  const adicionar = async (lista: FileList | null) => {
    if (!lista?.length) return;
    const vagas = LIMITE_FOTOS - fotos.length;
    if (vagas <= 0) return aoErro(`Até ${LIMITE_FOTOS} fotos por peça.`);
    const arquivos = [...lista].slice(0, vagas);
    const novas: FotoEditor[] = [];
    for (const a of arquivos) {
      try {
        const blob = await prepararFoto(a);
        novas.push({ tipo: "nova", chave: crypto.randomUUID(), blob, previa: URL.createObjectURL(blob) });
      } catch (e) {
        aoErro(`${a.name}: ${e instanceof Error ? e.message : "não foi possível usar a foto"}.`);
      }
    }
    if (lista.length > vagas) aoErro(`Só cabem mais ${vagas} foto(s). As demais ficaram de fora.`);
    if (novas.length) aoMudar([...atuais.current, ...novas]);
    if (camera.current) camera.current.value = "";
    if (galeria.current) galeria.current.value = "";
  };
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= fotos.length) return;
    const l = [...fotos];
    [l[i], l[j]] = [l[j]!, l[i]!];
    aoMudar(l);
  };
  const remover = (i: number) => {
    const f = fotos[i]!;
    if (f.tipo === "nova") URL.revokeObjectURL(f.previa);
    aoMudar(fotos.filter((_, k) => k !== i));
  };

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {fotos.map((f, i) => (
          <div key={f.tipo === "salva" ? f.caminho : f.chave} className="relative overflow-hidden rounded-xl border border-linha bg-creme">
            {/* eslint-disable-next-line @next/next/no-img-element -- prévia local ou URL assinada do Storage privado */}
            <img src={f.previa} alt={`Foto ${i + 1}`} className="aspect-[4/5] w-full object-cover" />
            {i === 0 && (
              <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-marrom/90 px-2 py-0.5 text-[0.65rem] font-semibold text-creme">
                <Star size={10} aria-hidden /> Principal
              </span>
            )}
            <button type="button" disabled={desabilitado} onClick={() => remover(i)} className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-full bg-black/55 text-white" aria-label={`Remover foto ${i + 1}`}>
              <X size={16} aria-hidden />
            </button>
            {fotos.length > 1 && (
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/50 to-transparent p-1">
                <button type="button" disabled={desabilitado || i === 0} onClick={() => mover(i, -1)} className="flex size-9 items-center justify-center rounded-full text-white disabled:opacity-30" aria-label={i === 1 ? "Tornar principal" : "Mover para antes"}>
                  <ChevronLeft size={18} aria-hidden />
                </button>
                <button type="button" disabled={desabilitado || i === fotos.length - 1} onClick={() => mover(i, 1)} className="flex size-9 items-center justify-center rounded-full text-white disabled:opacity-30" aria-label="Mover para depois">
                  <ChevronRight size={18} aria-hidden />
                </button>
              </div>
            )}
          </div>
        ))}
        {fotos.length < LIMITE_FOTOS && (
          <>
            {/* Câmera e galeria em botões separados: no iPhone e no Android o "capture" sozinho esconde a galeria */}
            <label className={`flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-linha bg-papel text-center text-xs font-semibold text-texto-suave hover:border-caramelo ${desabilitado ? "pointer-events-none opacity-50" : ""}`}>
              <Camera size={24} aria-hidden />
              Tirar foto
              <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => adicionar(e.target.files)} disabled={desabilitado} />
            </label>
            <label className={`flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-linha bg-papel text-center text-xs font-semibold text-texto-suave hover:border-caramelo ${desabilitado ? "pointer-events-none opacity-50" : ""}`}>
              <ImagePlus size={24} aria-hidden />
              Da galeria
              <input ref={galeria} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple className="sr-only" onChange={(e) => adicionar(e.target.files)} disabled={desabilitado} />
            </label>
          </>
        )}
      </div>
      <p className="mt-1.5 text-xs text-texto-suave">A primeira é a principal. Use as setas para mudar a ordem. As fotos são reduzidas antes de enviar, para carregar rápido.</p>
    </div>
  );
}
