/** Busca sem diferença de acento e maiúsculas: "Vestído" encontra "vestido". */
export function normalizarBusca(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Todas as palavras do termo aparecem em algum dos campos (ordem livre). */
export function combinaBusca(termo: string, campos: readonly (string | null | undefined)[]): boolean {
  const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return true;
  const alvo = campos.map(normalizarBusca).join(" ");
  return palavras.every((p) => alvo.includes(p));
}
