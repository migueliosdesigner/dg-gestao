/**
 * Códigos (SKU) automáticos para o cadastro rápido.
 * Peça: iniciais do nome + sufixo curto ("Vestido Midi Linho" → "VML-7K2").
 * Variante: código da peça + cor + tamanho ("VML-7K2-PRE-M").
 * Sem acentos, só letras, números e hífen. A unicidade final é garantida pelo banco.
 */
import { normalizarBusca } from "@/lib/texto";

const limpar = (t: string) => normalizarBusca(t).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

export function codigoPeca(nome: string, sufixo: string): string {
  const palavras = limpar(nome).split(" ").filter((p) => p.length > 1 || /\d/.test(p));
  const iniciais = palavras.length >= 2 ? palavras.slice(0, 3).map((p) => p[0]).join("") : (palavras[0] ?? "DG").slice(0, 3);
  return `${iniciais || "DG"}-${limpar(sufixo).replace(/ /g, "").slice(0, 4) || "1"}`;
}

export function codigoVariante(base: string, cor: string | null, tamanho: string | null): string {
  const partes = [base];
  const c = cor ? limpar(cor).replace(/ /g, "").slice(0, 3) : "";
  const t = tamanho ? limpar(tamanho).replace(/ /g, "") : "";
  if (c) partes.push(c);
  if (t) partes.push(t);
  return partes.join("-");
}

/** Sufixo aleatório curto (sem 0/O/1/I para não confundir na etiqueta). */
export function sufixoAleatorio(aleatorio: () => number = Math.random): string {
  const letras = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 3 }, () => letras[Math.floor(aleatorio() * letras.length)]).join("");
}

/** Variantes da grade cor × tamanho; sem cores, uma linha só. Códigos repetidos ganham número. */
export function gradeVariantes(base: string, cores: readonly string[], tamanhos: readonly string[]): { sku: string; cor: string | null; tamanho: string | null }[] {
  const cs = cores.length ? cores : [null];
  const ts = tamanhos.length ? tamanhos : [null];
  const vistos = new Map<string, number>();
  const lista: { sku: string; cor: string | null; tamanho: string | null }[] = [];
  for (const cor of cs)
    for (const tamanho of ts) {
      let sku = codigoVariante(base, cor, tamanho);
      const n = vistos.get(sku) ?? 0;
      vistos.set(sku, n + 1);
      if (n > 0) sku = `${sku}${n + 1}`;
      lista.push({ sku, cor, tamanho });
    }
  return lista;
}
