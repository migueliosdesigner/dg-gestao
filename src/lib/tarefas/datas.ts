/** Datas das tarefas no fuso de São Paulo (o banco guarda timestamptz). */
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function partesSP(iso: string): { dia: string; hora: string } {
  const p = Object.fromEntries(FMT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

/** Dias entre duas datas "AAAA-MM-DD" (b − a). */
export function diferencaDias(a: string, b: string): number {
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86400000);
}

/** Move um instante para outro dia mantendo o horário (São Paulo não tem horário de verão desde 2019). */
export function moverParaDia(iso: string, novoDia: string): string {
  const delta = diferencaDias(partesSP(iso).dia, novoDia);
  return new Date(new Date(iso).getTime() + delta * 86400000).toISOString();
}
