import { describe, expect, it } from "vitest";
import { agendaProxima, contasPendentesAte, eventosAutomaticos } from "./automaticos";

const moeda = (c: number) => `R$ ${(c / 100).toFixed(2)}`;
const base = { de: "2026-12-01", ate: "2026-12-31", hoje: "2026-12-10", contas: [], clientes: [], metas: [], moeda };

describe("eventosAutomaticos", () => {
  it("contas no período, com situação; pagas e fora do período ficam de fora do tom de alerta", () => {
    const ev = eventosAutomaticos({
      ...base,
      contas: [
        { id: "a", descricao: "Aluguel", valor_centavos: 150000, vencimento: "2026-12-05", pago_em: null },
        { id: "b", descricao: "Internet", valor_centavos: 9990, vencimento: "2026-12-12", pago_em: null },
        { id: "c", descricao: "Contadora", valor_centavos: 40000, vencimento: "2026-12-20", pago_em: "2026-12-09" },
        { id: "d", descricao: "Luz", valor_centavos: 20000, vencimento: "2027-01-05", pago_em: null },
      ],
    });
    expect(ev.map((x) => [x.id, x.tom])).toEqual([
      ["conta:a", "erro"],
      ["conta:b", "alerta"],
      ["conta:c", "neutro"],
    ]);
    expect(ev[0]!.detalhe).toBe("R$ 1500.00 · Atrasada");
    expect(ev[0]!.href).toBe("/despesas?mes=2026-12");
  });

  it("aniversário cai no ano certo, inclusive na virada do ano e em 29/02", () => {
    const ev = eventosAutomaticos({
      ...base,
      de: "2026-12-28",
      ate: "2027-03-05",
      clientes: [
        { id: "1", nome: "Ana Souza", data_nascimento: "1990-01-02", ativo: true },
        { id: "2", nome: "Bia", data_nascimento: "1992-02-29", ativo: true },
        { id: "3", nome: "Inativa", data_nascimento: "1990-01-03", ativo: false },
      ],
    });
    expect(ev.map((x) => [x.dia, x.titulo])).toEqual([
      ["2027-01-02", "Aniversário de Ana"],
      ["2027-02-28", "Aniversário de Bia"],
    ]);
  });

  it("meta aparece no primeiro dia do mês", () => {
    const ev = eventosAutomaticos({ ...base, metas: [{ mes: "2026-12", faturamentoCentavos: 3000000 }, { mes: "2027-01", faturamentoCentavos: 1 }] });
    expect(ev).toHaveLength(1);
    expect(ev[0]!.dia).toBe("2026-12-01");
    expect(ev[0]!.titulo).toBe("Meta de dezembro de 2026: R$ 30000.00");
  });
});

it("contasPendentesAte inclui atrasadas e ordena por vencimento", () => {
  const c = contasPendentesAte(
    [
      { id: "x", vencimento: "2026-12-15", pago_em: null },
      { id: "y", vencimento: "2026-11-30", pago_em: null },
      { id: "z", vencimento: "2026-12-01", pago_em: "2026-12-01" },
      { id: "w", vencimento: "2026-12-30", pago_em: null },
    ],
    "2026-12-17",
  );
  expect(c.map((x) => x.id)).toEqual(["y", "x"]);
});

describe("agendaProxima", () => {
  it("junta atrasadas, tarefas (com repetição), contas e aniversários dos próximos dias", () => {
    const a = agendaProxima({
      hoje: "2026-12-10",
      dias: 7,
      moeda,
      metas: [],
      contas: [
        { id: "old", descricao: "Luz", valor_centavos: 100, vencimento: "2026-12-01", pago_em: null },
        { id: "nov", descricao: "Aluguel", valor_centavos: 100, vencimento: "2026-12-12", pago_em: null },
        { id: "fora", descricao: "Internet", valor_centavos: 100, vencimento: "2026-12-20", pago_em: null },
      ],
      clientes: [{ id: "c", nome: "Carla Dias", data_nascimento: "1980-12-11", ativo: true }],
      tarefas: [
        { id: "t1", titulo: "Post do lançamento", status: "a_fazer", inicio: "2026-12-10T15:00:00Z", prioridade: "alta" },
        { id: "t2", titulo: "Stories", status: "a_fazer", inicio: "2026-12-01T15:00:00Z", recorrencia: "semanal" },
        { id: "t3", titulo: "Feita", status: "feito", inicio: "2026-12-11T15:00:00Z" },
      ],
    });
    expect(a.map((x) => [x.dia, x.titulo, x.tom])).toEqual([
      ["2026-12-01", "Pagar Luz", "erro"],
      ["2026-12-10", "Post do lançamento", "alerta"],
      ["2026-12-11", "Aniversário de Carla", "neutro"],
      ["2026-12-12", "Pagar Aluguel", "alerta"],
      ["2026-12-15", "Stories", "neutro"],
    ]);
  });
});
