import { describe, expect, it } from "vitest";
import { diasDaSemana, expandirOcorrencias, gradeDoMes } from "./recorrencia";

const t = (id: string, inicio: string, recorrencia: "diaria" | "semanal" | "mensal" | null) => ({ id, inicio, recorrencia });

describe("ocorrências", () => {
  it("tarefa única só aparece no dia dela", () => {
    const r = expandirOcorrencias([t("a", "2026-12-10T12:00:00", null)], "2026-12-01", "2026-12-31");
    expect(r.map((o) => o.dia)).toEqual(["2026-12-10"]);
    expect(expandirOcorrencias([t("a", "2026-11-10T12:00:00", null)], "2026-12-01", "2026-12-31")).toEqual([]);
  });

  it("semanal começa na data original e segue de 7 em 7 dias", () => {
    const r = expandirOcorrencias([t("a", "2026-11-26T12:00:00", "semanal")], "2026-12-01", "2026-12-31");
    expect(r.map((o) => o.dia)).toEqual(["2026-12-03", "2026-12-10", "2026-12-17", "2026-12-24", "2026-12-31"]);
    expect(r.every((o) => !o.original)).toBe(true);
  });

  it("mensal no dia 31 cai no último dia de fevereiro", () => {
    const r = expandirOcorrencias([t("a", "2027-01-31T12:00:00", "mensal")], "2027-01-01", "2027-04-30");
    expect(r.map((o) => o.dia)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(r[0]!.original).toBe(true);
  });

  it("diária respeita a janela", () => {
    expect(expandirOcorrencias([t("a", "2026-12-30T12:00:00", "diaria")], "2026-12-01", "2027-01-02")).toHaveLength(4);
  });
});

describe("grade do calendário", () => {
  it("dezembro de 2026 começa no domingo 29/11 e termina no sábado 02/01", () => {
    const g = gradeDoMes(2026, 11);
    expect(g[0]).toBe("2026-11-29");
    expect(g.at(-1)).toBe("2027-01-02");
    expect(g.length % 7).toBe(0);
  });
  it("semana de domingo a sábado", () => {
    expect(diasDaSemana("2026-12-09")).toEqual(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
  });
});
