import { describe, expect, it } from "vitest";
import { diferencaDias, moverParaDia, partesSP } from "./datas";

describe("datas das tarefas", () => {
  it("lê dia e hora em Brasília", () => {
    expect(partesSP("2026-12-10T22:30:00Z")).toEqual({ dia: "2026-12-10", hora: "19:30" });
    expect(partesSP("2026-12-11T01:00:00Z")).toEqual({ dia: "2026-12-10", hora: "22:00" });
    expect(partesSP("2026-12-10T12:00:00-03:00")).toEqual({ dia: "2026-12-10", hora: "12:00" });
  });
  it("diferença de dias atravessando mês e ano", () => {
    expect(diferencaDias("2026-12-30", "2027-01-02")).toBe(3);
    expect(diferencaDias("2026-12-10", "2026-12-08")).toBe(-2);
  });
  it("move mantendo o horário", () => {
    expect(partesSP(moverParaDia("2026-12-10T22:30:00Z", "2026-12-15"))).toEqual({ dia: "2026-12-15", hora: "19:30" });
  });
});
