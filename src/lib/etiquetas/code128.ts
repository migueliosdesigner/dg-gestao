/**
 * Código de barras Code 128 (conjunto B: letras, números e símbolos ASCII 32–126), sem dependência.
 * Os leitores de código de barras USB "digitam" o SKU, e a busca do PDV acha a variante pelo SKU exato.
 *
 * Símbolo = início B (104) + caracteres (ASCII − 32) + verificador + parada.
 * Verificador = (104 + Σ valor_i × i) mod 103, com i começando em 1.
 */
export const PADROES: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232",
];
const INICIO_B = 104;
const PARADA = "2331112";

/** Valores dos símbolos (sem a parada), ou null se houver caractere fora do conjunto B. */
export function simbolosCode128B(texto: string): number[] | null {
  const valores: number[] = [];
  for (const c of texto) {
    const cod = c.charCodeAt(0);
    if (cod < 32 || cod > 126) return null;
    valores.push(cod - 32);
  }
  const soma = valores.reduce((t, v, i) => t + v * (i + 1), INICIO_B);
  return [INICIO_B, ...valores, soma % 103];
}

/** Larguras alternadas (barra, espaço, barra, …) em módulos, incluindo a parada. Null se o texto não couber no conjunto B. */
export function largurasCode128(texto: string): number[] | null {
  const s = simbolosCode128B(texto);
  if (!s || texto.length === 0) return null;
  return [...s.map((v) => PADROES[v]!), PARADA].join("").split("").map(Number);
}
