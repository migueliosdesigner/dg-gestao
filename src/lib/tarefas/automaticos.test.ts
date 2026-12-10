import { describe, expect, it } from "vitest";
import { agendaProxima, aniversarioNoAno, contasPendentesAte, eventosAutomaticos } from "./automaticos";

const moeda = (c: number) => `R$ ${(c / 100).toFixed(2)}`;
const base = { de: "2026-12-01", ate: "2026-12-31", hoje: "2026-12-10", contas: [], clientes: [], metas: [], moeda };

describe("eventosAutomaticos", () => {
  it("vencimentos no período com situação derivada; IDs estáveis e ações", () => {
    const ev = eventosAutomaticos({
      ...base,
      contas: [
        { id: "a", descricao: "Aluguel", valor_centavos: 150000, vencimento: "2026-12-05", pago_em: null, pago_centavos: 50000 },
        { id: "b", descricao: "Internet", valor_centavos: 9990, vencimento: "2026-12-12", pago_em: null, pago_centavos: 0 },
        { id: "c", descricao: "Contadora", valor_centavos: 40000, vencimento: "2026-12-20", pago_em: "2026-12-09", pago_centavos: 40000 },
        { id: "d", descricao: "Luz", valor_centavos: 20000, vencimento: "2027-01-05", pago_em: null, pago_centavos: 0 },
      ],
    });
    expect(ev.map((x) => [x.id, x.tom])).toEqual([
      ["venc:a", "erro"],
      ["venc:b", "alerta"],
      ["venc:c", "ok"],
    ]);
    expect(ev[0]!.detalhe).toBe("Falta R$ 1000.00 de R$ 1500.00 · Vencido");
    expect(ev[0]!.acoes.map((a) => a.href)).toEqual(["/despesas?mes=2026-12&conta=a", "/despesas?mes=2026-12&pagar=a"]);
    expect(ev[2]!.detalhe).toBe("R$ 400.00 · Pago em 09/12");
    expect(ev[2]!.acoes).toHaveLength(1); // quitada: sem "Registrar pagamento"
  });

  it("pagamento aparece na data efetiva, separado do vencimento; estornado some", () => {
    const contas = [{ id: "a", descricao: "Aluguel", valor_centavos: 150000, vencimento: "2026-11-28", pago_em: "2026-12-02", pago_centavos: 150000 }];
    const ev = eventosAutomaticos({
      ...base,
      contas,
      pagamentos: [
        { id: "p1", conta_id: "a", tipo: "pagamento", estorno_de: null, data: "2026-12-02", valor_centavos: 150000, forma: "pix" },
        { id: "p2", conta_id: "a", tipo: "pagamento", estorno_de: null, data: "2026-12-01", valor_centavos: 150000, forma: "boleto" },
        { id: "e2", conta_id: "a", tipo: "estorno", estorno_de: "p2", data: "2026-12-01", valor_centavos: 150000, forma: "boleto" },
        { id: "p3", conta_id: "outra", tipo: "pagamento", estorno_de: null, data: "2026-12-03", valor_centavos: 1, forma: null },
      ],
    });
    // vencimento (28/11) fora da janela; só o pagamento de 02/12
    expect(ev.map((x) => [x.id, x.dia, x.tipo])).toEqual([["pag:p1", "2026-12-02", "pagamento"]]);
    expect(ev[0]!.detalhe).toBe("R$ 1500.00 · PIX · vencimento 28/11");
  });

  it("derivar duas vezes dá os mesmos IDs (sem duplicar) e reflete a mudança do cadastro", () => {
    const contas = [{ id: "a", descricao: "Água", valor_centavos: 100, vencimento: "2026-12-15", pago_em: null, pago_centavos: 0 }];
    const a = eventosAutomaticos({ ...base, contas });
    const b = eventosAutomaticos({ ...base, contas: [{ ...contas[0]!, vencimento: "2026-12-18" }] });
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(b[0]!.dia).toBe("2026-12-18");
  });

  it("aniversário cai no ano certo, inclusive na virada do ano e em 29/02", () => {
    const ev = eventosAutomaticos({
      ...base,
      de: "2026-12-28",
      ate: "2027-03-05",
      clientes: [
        { id: "1", nome: "Ana Souza", data_nascimento: "1990-01-02", ativo: true, telefone: "(31) 99999-8888" },
        { id: "2", nome: "Bia", data_nascimento: "1992-02-29", ativo: true },
        { id: "3", nome: "Inativa", data_nascimento: "1990-01-03", ativo: false },
      ],
    });
    expect(ev.map((x) => [x.dia, x.titulo])).toEqual([
      ["2027-01-02", "Aniversário de Ana"],
      ["2027-02-28", "Aniversário de Bia"],
    ]);
    expect(ev[0]!.id).toBe("aniv:1:2027");
    expect(ev[0]!.acoes.map((a) => a.rotulo)).toEqual(["Ver perfil", "WhatsApp"]);
    expect(ev[0]!.acoes[1]!.href).toMatch(/^https:\/\/wa\.me\/5531999998888\?text=/);
    expect(ev[1]!.acoes).toHaveLength(1); // sem telefone, sem WhatsApp
  });

  it("aniversário anual: 29/02 em ano bissexto e não bissexto", () => {
    expect(aniversarioNoAno("1992-02-29", 2028)).toBe("2028-02-29");
    expect(aniversarioNoAno("1992-02-29", 2027)).toBe("2027-02-28");
    expect(aniversarioNoAno("1992-02-29", 2100)).toBe("2100-02-28");
    expect(aniversarioNoAno("1985-12-31", 2026)).toBe("2026-12-31");
    const ev = eventosAutomaticos({ ...base, de: "2026-01-01", ate: "2028-12-31", clientes: [{ id: "x", nome: "Bia", data_nascimento: "1992-02-29", ativo: true }] });
    expect(ev.map((x) => x.id)).toEqual(["aniv:x:2026", "aniv:x:2027", "aniv:x:2028"]);
    expect(ev.map((x) => x.dia)).toEqual(["2026-02-28", "2027-02-28", "2028-02-29"]);
  });

  it("meta aparece no primeiro dia do mês", () => {
    const ev = eventosAutomaticos({ ...base, metas: [{ mes: "2026-12", faturamentoCentavos: 3000000 }, { mes: "2027-01", faturamentoCentavos: 1 }] });
    expect(ev).toHaveLength(1);
    expect(ev[0]!.dia).toBe("2026-12-01");
    expect(ev[0]!.titulo).toBe("Meta de dezembro de 2026: R$ 30000.00");
  });
});

it("contasPendentesAte inclui vencidas e parciais e ordena por vencimento", () => {
  const c = contasPendentesAte(
    [
      { id: "x", vencimento: "2026-12-15", valor_centavos: 100, pago_centavos: 0 },
      { id: "y", vencimento: "2026-11-30", valor_centavos: 100, pago_centavos: 40 },
      { id: "z", vencimento: "2026-12-01", valor_centavos: 100, pago_centavos: 100 },
      { id: "w", vencimento: "2026-12-30", valor_centavos: 100, pago_centavos: 0 },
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
        { id: "old", descricao: "Luz", valor_centavos: 100, vencimento: "2026-12-01", pago_em: null, pago_centavos: 0 },
        { id: "nov", descricao: "Aluguel", valor_centavos: 100, vencimento: "2026-12-12", pago_em: null, pago_centavos: 0 },
        { id: "fora", descricao: "Internet", valor_centavos: 100, vencimento: "2026-12-20", pago_em: null, pago_centavos: 0 },
        { id: "quitada", descricao: "Água", valor_centavos: 100, vencimento: "2026-12-11", pago_em: "2026-12-09", pago_centavos: 100 },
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
