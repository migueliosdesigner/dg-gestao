import { describe, expect, it } from "vitest";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { filtrarContas, normalizarConta, ordenarContas, pagamentosValidos, pagoPorMes, prazoConta, restanteConta, resumirContas, situacaoConta, tomConta, type ContaPagar } from "./contas";

const hoje = "2026-12-10";
const c = (id: string, vencimento: string, valor: number, pago = 0, categoria_id: string | null = null): ContaPagar & { categoria_id: string | null } => ({
  id,
  descricao: id,
  valor_centavos: valor,
  vencimento,
  pago_em: pago >= valor ? vencimento : null,
  pago_centavos: pago,
  categoria_id,
});

describe("situação derivada", () => {
  it("pelo vencimento comparado com hoje", () => {
    expect(situacaoConta(c("a", "2026-12-09", 100), hoje)).toBe("atrasada");
    expect(situacaoConta(c("a", "2026-12-10", 100), hoje)).toBe("vence_hoje");
    expect(situacaoConta(c("a", "2026-12-11", 100), hoje)).toBe("a_vencer");
    expect(situacaoConta(c("a", "2026-12-01", 100, 100), hoje)).toBe("paga");
  });

  it("parcial mantém o saldo e a situação de vencimento", () => {
    const vencida = c("a", "2026-12-05", 30000, 10000);
    expect(situacaoConta(vencida, hoje)).toBe("parcial");
    expect(restanteConta(vencida)).toBe(20000);
    expect(prazoConta(vencida.vencimento, hoje)).toBe("vencida");
    expect(tomConta(vencida, hoje)).toBe("erro");
    expect(tomConta(c("b", "2026-12-13", 100, 50), hoje)).toBe("alerta");
    expect(tomConta(c("b", "2026-12-14", 100, 50), hoje)).toBe("neutro");
    expect(tomConta(c("b", "2026-12-01", 100, 100), hoje)).toBe("ok");
  });

  it("virada de mês e de ano contam os dias certos", () => {
    expect(prazoConta("2027-01-02", "2026-12-31")).toBe("proxima");
    expect(prazoConta("2027-01-04", "2026-12-31")).toBe("futura");
    expect(prazoConta("2026-11-30", "2026-12-01")).toBe("vencida");
    expect(prazoConta("2026-03-01", "2026-02-28")).toBe("proxima");
  });

  it("hoje no fuso de São Paulo: 23h30 do dia 9 em SP ainda é dia 9 (já é dia 10 em UTC)", () => {
    const dia = diaEmSaoPaulo(new Date("2026-12-10T02:30:00Z"));
    expect(dia).toBe("2026-12-09");
    expect(situacaoConta(c("a", "2026-12-10", 100), dia)).toBe("a_vencer");
    expect(situacaoConta(c("a", "2026-12-09", 100), dia)).toBe("vence_hoje");
    expect(situacaoConta(c("a", "2026-12-09", 100), diaEmSaoPaulo(new Date("2026-12-10T03:00:00Z")))).toBe("atrasada");
  });

  it("banco sem a migration 0012: pago_em vira pagamento integral", () => {
    expect(normalizarConta({ valor_centavos: "500", pago_em: "2026-12-01" }).pago_centavos).toBe(500);
    expect(normalizarConta({ valor_centavos: 500, pago_em: null }).pago_centavos).toBe(0);
    expect(normalizarConta({ valor_centavos: 500, pago_em: null, pago_centavos: "200" }).pago_centavos).toBe(200);
  });
});

describe("totais, ordem e filtros", () => {
  const lista = [
    c("aluguel", "2026-12-05", 300000, 100000, "fixa"),
    c("luz", "2026-12-10", 25000),
    c("contador", "2026-12-20", 60000, 0, "fixa"),
    c("internet", "2026-12-02", 15000, 15000),
    c("agua", "2026-12-12", 8000),
  ];

  it("totais do mês não contam o pago parcial duas vezes", () => {
    expect(resumirContas(lista, hoje)).toEqual({
      totalCentavos: 408000,
      pagoCentavos: 115000,
      aPagarCentavos: 293000,
      atrasadoCentavos: 200000,
      atrasadas: 1,
      vencendoCentavos: 33000,
      vencendo: 2,
    });
    const r = resumirContas(lista, hoje);
    expect(r.pagoCentavos + r.aPagarCentavos).toBe(r.totalCentavos);
  });

  it("vencidas primeiro, depois as mais próximas, quitadas no fim", () => {
    expect(ordenarContas(lista, hoje).map((x) => x.id)).toEqual(["aluguel", "luz", "agua", "contador", "internet"]);
  });

  it("filtra por situação e categoria", () => {
    expect(filtrarContas(lista, { situacao: "atrasada" }, hoje).map((x) => x.id)).toEqual(["aluguel"]);
    expect(filtrarContas(lista, { situacao: "parcial" }, hoje).map((x) => x.id)).toEqual(["aluguel"]);
    expect(filtrarContas(lista, { situacao: "paga" }, hoje).map((x) => x.id)).toEqual(["internet"]);
    expect(filtrarContas(lista, { situacao: "a_vencer" }, hoje).map((x) => x.id)).toEqual(["contador", "agua"]);
    expect(filtrarContas(lista, { categoria: "fixa" }, hoje).map((x) => x.id)).toEqual(["aluguel", "contador"]);
    expect(filtrarContas(lista, { categoria: "sem", situacao: "vence_hoje" }, hoje).map((x) => x.id)).toEqual(["luz"]);
  });
});

describe("caixa", () => {
  const p = (id: string, data: string, valor: number, tipo: "pagamento" | "estorno" = "pagamento", estorno_de: string | null = null) => ({ id, data, valor_centavos: valor, tipo, estorno_de });

  it("soma pela data efetiva do pagamento; estorno anula", () => {
    // Aluguel de novembro pago em 02/12 conta em dezembro no caixa; o pagamento errado de 30/11 foi estornado.
    const pags = [p("1", "2026-12-02", 150000), p("2", "2026-12-10", 9990), p("3", "2026-11-30", 5000), p("4", "2026-11-30", 5000, "estorno", "3"), p("5", "2026-11-15", 7000)];
    expect(pagoPorMes(pags)).toEqual({ "2026-12": 159990, "2026-11": 7000 });
    expect(pagamentosValidos(pags).map((x) => x.id)).toEqual(["1", "2", "5"]);
  });
});
