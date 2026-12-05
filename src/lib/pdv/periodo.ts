/** Períodos de filtro de vendas, contados no fuso de São Paulo. */
export const PERIODOS = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7d", rotulo: "7 dias" },
  { valor: "30d", rotulo: "30 dias" },
  { valor: "mes", rotulo: "Este mês" },
  { valor: "todos", rotulo: "Tudo" },
] as const;
export type Periodo = (typeof PERIODOS)[number]["valor"];

export function diaEmSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

/** Início do período em ISO (−03:00), ou null para "todos". */
export function inicioDoPeriodo(periodo: string, agora = new Date()): string | null {
  const hoje = diaEmSaoPaulo(agora);
  const [a, m, d] = hoje.split("-").map(Number) as [number, number, number];
  const iso = (dt: Date) => `${dt.toISOString().slice(0, 10)}T00:00:00-03:00`;
  switch (periodo) {
    case "hoje":
      return `${hoje}T00:00:00-03:00`;
    case "7d":
      return iso(new Date(Date.UTC(a, m - 1, d - 6)));
    case "30d":
      return iso(new Date(Date.UTC(a, m - 1, d - 29)));
    case "mes":
      return `${hoje.slice(0, 7)}-01T00:00:00-03:00`;
    default:
      return null;
  }
}
