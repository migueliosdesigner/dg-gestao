/** Meses no calendário da loja (datas "AAAA-MM-DD" já no fuso de São Paulo). */

/** "AAAA-MM" de um dia "AAAA-MM-DD". */
export const mesDoDia = (dia: string) => dia.slice(0, 7);

export function diasNoMes(mes: string): number {
  return new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate();
}

/** Primeiro e último dia do mês. */
export function limitesDoMes(mes: string): { de: string; ate: string } {
  return { de: `${mes}-01`, ate: `${mes}-${String(diasNoMes(mes)).padStart(2, "0")}` };
}

/** Soma (ou subtrai) meses: deslocarMes("2026-01", -1) = "2025-12". */
export function deslocarMes(mes: string, delta: number): string {
  const total = +mes.slice(0, 4) * 12 + (+mes.slice(5, 7) - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Os últimos `n` meses terminando em `mes`, do mais antigo ao mais recente. */
export function ultimosMeses(mes: string, n: number): string[] {
  return Array.from({ length: n }, (_, k) => deslocarMes(mes, k - n + 1));
}

const NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "dezembro de 2026" (ou "dez/26" curto). */
export function nomeDoMes(mes: string, curto = false): string {
  const nome = NOMES[+mes.slice(5, 7) - 1]!;
  return curto ? `${nome.slice(0, 3)}/${mes.slice(2, 4)}` : `${nome} de ${mes.slice(0, 4)}`;
}
