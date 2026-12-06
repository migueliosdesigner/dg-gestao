import { describe, expect, it } from "vitest";
import { ordenarContas, resumirContas, situacaoConta, type ContaPagar } from "./contas";

const hoje = "2026-12-10";
const c = (id: string, vencimento: string, valor: number, pago_em: string | null = null): ContaPagar => ({ id, descricao: id, valor_centavos: valor, vencimento, pago_em });

describe("contas a pagar", () => {
  it("situação pela data de hoje", () => {
    expect(situacaoConta(c("a", "2026-12-09", 1), hoje)).toBe("atrasada");
    expect(situacaoConta(c("a", "2026-12-10", 1), hoje)).toBe("vence_hoje");
    expect(situacaoConta(c("a", "2026-12-13", 1), hoje)).toBe("proxima");
    expect(situacaoConta(c("a", "2026-12-14", 1), hoje)).toBe("a_vencer");
    expect(situacaoConta(c("a", "2026-12-01", 1, "2026-12-01"), hoje)).toBe("paga");
  });

  it("totais do mês", () => {
    const lista = [c("aluguel", "2026-12-05", 300000), c("luz", "2026-12-10", 25000), c("contador", "2026-12-20", 60000), c("internet", "2026-12-02", 15000, "2026-12-02")];
    expect(resumirContas(lista, hoje)).toEqual({ totalCentavos: 400000, pagoCentavos: 15000, aPagarCentavos: 385000, atrasadoCentavos: 300000, atrasadas: 1, vencendo: 1 });
    expect(ordenarContas(lista, hoje).map((x) => x.id)).toEqual(["aluguel", "luz", "contador", "internet"]);
  });
});
