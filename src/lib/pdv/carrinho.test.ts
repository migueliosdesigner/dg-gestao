import { describe, expect, it } from "vitest";
import { CONFIGURACAO_PADRAO, montarContextoLoja } from "@/lib/financeiro";
import { descontoPercentual, rateioDaVenda, resumirCarrinho, type ItemCarrinho } from "./carrinho";

const ctx = montarContextoLoja({
  configuracao: { ...CONFIGURACAO_PADRAO, faturamentoReferenciaCentavos: 2000000, aliquotaImpostoVenda: 0.06 },
  despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }],
  formaPadrao: null,
  canalPadrao: null,
});
const camiseta: ItemCarrinho = { variante_id: "v", descricao: "Camiseta · P", quantidade: 1, preco_unitario_centavos: 4990, desconto_centavos: 0, custo_centavos: 2850, saldo: 3 };
const taxas = { imposto: 0.06, pagamento: 0.035, taxaFixaPagamentoCentavos: 0, canal: 0, comissao: 0 };

describe("resumo do carrinho", () => {
  it("reproduz o exemplo de FORMULAS.md: MC 16,66 e resultado 9,17", () => {
    const r = resumirCarrinho([camiseta], taxas, ctx, 0);
    expect(r.total).toBe(4990);
    expect(r.dv).toBe(0.095);
    expect(r.pedido.centavos.margemContribuicao).toBe(1666);
    expect(r.pedido.centavos.resultadoEstimado).toBe(917);
    expect(r.margemResultado).toBeCloseTo(917 / 4990, 10);
  });

  it("desconto do pedido e taxa fixa: receita 45,00, variáveis 4,275 + 0,40", () => {
    const r = resumirCarrinho([camiseta], { ...taxas, taxaFixaPagamentoCentavos: 40 }, ctx, 490);
    expect(r.total).toBe(4500);
    expect(r.descontos).toBe(490);
    // variáveis = 4,7405 − 0,4655 + 0,40 = 4,675 → MC = 45 − 28,50 − 4,675 = 11,825 → 11,83
    expect(r.pedido.centavos.margemContribuicao).toBe(1183);
  });

  it("acusa quantidade acima do saldo", () => {
    expect(resumirCarrinho([{ ...camiseta, quantidade: 4 }], taxas, ctx, 0).semEstoque).toEqual(["Camiseta · P"]);
  });

  it("carrinho vazio não divide por zero", () => {
    const r = resumirCarrinho([], taxas, ctx, 0);
    expect(r.total).toBe(0);
    expect(r.margemContribuicao).toBeNull();
  });
});

describe("rateio da venda (igual ao banco)", () => {
  it("percentual: 0,15", () => expect(rateioDaVenda(ctx)).toEqual({ rf: 0.15, fixoPorPeca: 0 }));
  it("valor por peça: 3.000 ÷ 200 = 15,00 e RF zero", () => {
    const c = montarContextoLoja({ configuracao: { ...CONFIGURACAO_PADRAO, metodoRateio: "valor_por_peca", pecasPrevistasMes: 200 }, despesas: [{ valorCentavos: 300000, periodicidade: "mensal" }], formaPadrao: null, canalPadrao: null });
    expect(rateioDaVenda(c)).toEqual({ rf: 0, fixoPorPeca: 1500 });
  });
});

describe("desconto em %", () => {
  it("10% de 49,90 = 4,99; 15% de 49,90 = 7,485 → 7,49", () => {
    expect(descontoPercentual(4990, 0.1)).toBe(499);
    expect(descontoPercentual(4990, 0.15)).toBe(749);
  });
});
