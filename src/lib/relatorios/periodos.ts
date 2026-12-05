/** Períodos dos relatórios, no calendário de São Paulo. */
import { deslocarMes, limitesDoMes } from "./periodo";

export const PERIODOS_RELATORIO = [
  { valor: "mes", rotulo: "Este mês" },
  { valor: "mes_anterior", rotulo: "Mês passado" },
  { valor: "3m", rotulo: "Últimos 3 meses" },
  { valor: "12m", rotulo: "Últimos 12 meses" },
  { valor: "ano", rotulo: "Este ano" },
  { valor: "tudo", rotulo: "Tudo" },
] as const;
export type PeriodoRelatorio = (typeof PERIODOS_RELATORIO)[number]["valor"];

/** de/ate inclusive ("AAAA-MM-DD"); "tudo" começa em null. "3m" e "12m" contam o mês atual. */
export function intervaloDoPeriodo(periodo: PeriodoRelatorio, hoje: string): { de: string | null; ate: string } {
  const mes = hoje.slice(0, 7);
  switch (periodo) {
    case "mes":
      return { de: `${mes}-01`, ate: hoje };
    case "mes_anterior":
      return limitesDoMes(deslocarMes(mes, -1));
    case "3m":
      return { de: `${deslocarMes(mes, -2)}-01`, ate: hoje };
    case "12m":
      return { de: `${deslocarMes(mes, -11)}-01`, ate: hoje };
    case "ano":
      return { de: `${hoje.slice(0, 4)}-01-01`, ate: hoje };
    case "tudo":
      return { de: null, ate: hoje };
  }
}

export const ehPeriodo = (v: string | undefined): v is PeriodoRelatorio => PERIODOS_RELATORIO.some((p) => p.valor === v);
