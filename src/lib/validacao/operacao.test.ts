import { describe, expect, it } from "vitest";
import { esquemaCliente, esquemaTarefa, tarefaParaLinha } from "./operacao";

describe("tarefa", () => {
  it("dia inteiro grava meio-dia de Brasília (não muda de dia em nenhum fuso do Brasil)", () => {
    const t = esquemaTarefa.parse({ titulo: "Pagar fornecedor", dia: "2026-12-10" });
    expect(tarefaParaLinha(t)).toMatchObject({ inicio: "2026-12-10T12:00:00-03:00", fim: null, dia_inteiro: true, recorrencia: null, prioridade: "media" });
  });
  it("com horário", () => {
    const t = esquemaTarefa.parse({ titulo: "Live", dia: "2026-12-10", hora_inicio: "19:00", hora_fim: "20:30", recorrencia: "semanal" });
    expect(tarefaParaLinha(t)).toMatchObject({ inicio: "2026-12-10T19:00:00-03:00", fim: "2026-12-10T20:30:00-03:00", dia_inteiro: false, recorrencia: "semanal" });
  });
  it("fim antes do início é recusado", () => {
    const r = esquemaTarefa.safeParse({ titulo: "x", dia: "2026-12-10", hora_inicio: "19:00", hora_fim: "18:00" });
    expect(r.success).toBe(false);
  });
});

describe("cliente", () => {
  it("tira o @ do Instagram e valida UF", () => {
    expect(esquemaCliente.parse({ nome: "Ana", instagram: "@ana.moda", uf: "mg" })).toMatchObject({ instagram: "ana.moda", uf: "MG", email: null });
    expect(esquemaCliente.safeParse({ nome: "Ana", uf: "Minas" }).success).toBe(false);
  });
});
