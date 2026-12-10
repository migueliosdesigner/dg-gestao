import { describe, expect, it } from "vitest";
import { montarDRE, type DespesaDRE } from "./dre";
import { diaDaSemana, limitarFatias, montarGraficos, type EntradaGraficos } from "./graficos";
import { pedidoDaDevolucao, type PedidoAnalise } from "./vendas";

const base = { taxa_pagamento_snapshot: 0, taxa_fixa_pagamento_snapshot_centavos: 0, taxa_canal_snapshot: 0, comissao_snapshot: 0, imposto_snapshot: 0, rf_snapshot: 0, desconto_pedido_centavos: 0, canal_id: null, forma_pagamento_id: null };
const item = (id: string, variante: string, produto: string, qtd: number, preco: number, custo: number) => ({
  id, variante_id: variante, produto_id: produto, descricao: `${produto} · ${variante}`, quantidade: qtd, preco_unitario_centavos: preco, desconto_centavos: 0, custo_unitario_snapshot_centavos: custo, fixo_por_peca_snapshot_centavos: 0,
});
// Segunda 07/12/2026: Ana (já comprou antes) leva 2 vestidos P (2 × 200,00, custo 80,00).
const p1: PedidoAnalise = { ...base, id: "p1", numero: 1, data: "2026-12-07T15:00:00Z", status: "concluido", cliente_id: "ana", taxa_pagamento_snapshot: 0.05, itens: [item("i1", "vesP", "vestido", 2, 20000, 8000)] };
// Terça 08/12: Bia (nova) leva 1 blusa M (100,00, custo 40,00) e 1 vestido G (200,00, custo 80,00).
const p2: PedidoAnalise = { ...base, id: "p2", numero: 2, data: "2026-12-08T15:00:00Z", status: "concluido", cliente_id: "bia", itens: [item("i2", "bluM", "blusa", 1, 10000, 4000), item("i3", "vesG", "vestido", 1, 20000, 8000)] };
// Terça 08/12, 23h30 em SP (02h30 UTC de quarta): sem cliente, 1 blusa P.
const p3: PedidoAnalise = { ...base, id: "p3", numero: 3, data: "2026-12-09T02:30:00Z", status: "concluido", cliente_id: null, itens: [item("i4", "bluP", "blusa", 1, 10000, 4000)] };
// Cancelado: não entra em nada.
const p4: PedidoAnalise = { ...p1, id: "p4", numero: 4, status: "cancelado" };
// Novembro: Ana comprou 1 blusa.
const pNov: PedidoAnalise = { ...base, id: "p0", numero: 0, data: "2026-11-10T15:00:00Z", status: "concluido", cliente_id: "ana", itens: [item("i0", "bluM", "blusa", 1, 10000, 4000)] };
// Quinta 10/12: Bia devolve o vestido G (voltou ao estoque).
const dev = pedidoDaDevolucao(p2, { data: "2026-12-10T15:00:00Z", itens: [{ pedido_item_id: "i3", quantidade: 1, voltou_estoque: true }] });

const despesas: DespesaDRE[] = [
  { descricao: "Aluguel", valorCentavos: 150000, periodicidade: "mensal", tipo: "fixa", ativa: true, dataReferencia: "2026-01-01", categoria: "Ocupação" },
  { descricao: "Instagram", valorCentavos: 30000, periodicidade: "mensal", tipo: "variavel", ativa: true, dataReferencia: "2026-01-01", categoria: "Marketing" },
];

const entrada: EntradaGraficos = {
  mes: "2026-12",
  hoje: "2026-12-10",
  pedidos: [pNov, p1, p2, p3, p4, dev],
  despesas,
  metas: [{ mes: "2026-12", faturamentoCentavos: 100000 }],
  categoriaDoProduto: new Map([["vestido", "Vestidos"], ["blusa", "Blusas"]]),
  tamanhoDaVariante: new Map([["vesP", "P"], ["vesG", "G"], ["bluM", "M"], ["bluP", "P"]]),
  pagamentos: [
    { dia: "2026-12-07", forma: "Crédito", valorCentavos: 40000, parcelas: 3, vale: false },
    { dia: "2026-12-08", forma: "PIX", valorCentavos: 30000, parcelas: 1, vale: false },
    { dia: "2026-12-08", forma: "PIX", valorCentavos: 10000, parcelas: 1, vale: false },
    { dia: "2026-11-10", forma: "PIX", valorCentavos: 10000, parcelas: 1, vale: false },
  ],
  contas: [
    { vencimento: "2026-12-05", valorCentavos: 150000, pagoEm: "2026-12-05", pagoCentavos: 150000 },
    { vencimento: "2026-12-20", valorCentavos: 30000, pagoEm: null, pagoCentavos: 10000 },
    { vencimento: "2027-01-05", valorCentavos: 150000, pagoEm: null, pagoCentavos: 0 },
  ],
  clientesComCompraAntes: new Set(["ana"]),
};
const g = montarGraficos(entrada);

describe("gráficos do dashboard", () => {
  it("mensal bate com a DRE: faturamento − custos − despesas = resultado", () => {
    const dez = g.mensal.at(-1)!;
    const dre = montarDRE(entrada.pedidos, despesas, "2026-12");
    // vendas 400 + 300 + 100 − devolução 200 = 600,00; taxa 5% só no pedido 1 = 20,00; CMV 160 + 120 + 40 − 80 = 240,00
    expect(dez).toMatchObject({ faturamento: 60000, custos: 26000, despesas: 180000, meta: 100000, pedidos: 3 });
    expect(dez.resultado).toBe(dre.resultado);
    expect(dez.faturamento - dez.custos - dez.despesas).toBe(dez.resultado);
    expect(dez.ticketMedio).toBe(20000);
    expect(g.mensal).toHaveLength(6);
    expect(g.mensal.at(-2)).toMatchObject({ mes: "2026-11", faturamento: 10000, pedidos: 1 });
    expect(g.mensal[0]).toMatchObject({ mes: "2026-07", faturamento: 0, ticketMedio: null });
  });

  it("categoria e tamanho descontam a devolução; cancelado não entra", () => {
    expect(g.porCategoria).toEqual([
      { chave: "Vestidos", nome: "Vestidos", valor: 40000, detalhe: "2 peças" },
      { chave: "Blusas", nome: "Blusas", valor: 20000, detalhe: "2 peças" },
    ]);
    // G vendido e devolvido some; ordem de tamanho P, M
    expect(g.porTamanho.map((t) => [t.nome, t.valor])).toEqual([["P", 3], ["M", 1]]);
  });

  it("dia da semana no fuso de São Paulo (23h30 de terça é terça)", () => {
    expect(diaDaSemana("2026-12-08")).toBe(2);
    const terca = g.porDiaSemana.find((d) => d.nome === "Terça")!;
    expect(terca.pedidos).toBe(2);
    expect(g.porDiaSemana[0]!.nome).toBe("Segunda");
    expect(g.porDiaSemana.find((d) => d.nome === "Quarta")!.pedidos).toBe(0);
  });

  it("formas de pagamento pelos pagamentos reais do mês (pagamento dividido conta em cada forma)", () => {
    expect(g.formas).toEqual([
      { chave: "Crédito", nome: "Crédito", valor: 40000 },
      { chave: "PIX", nome: "PIX", valor: 40000 },
    ]);
  });

  it("clientes novas × recorrentes contam pessoas; venda sem cliente fica à parte", () => {
    expect(g.clientes).toEqual({ novas: 1, recorrentes: 1, receitaNovas: 30000, receitaRecorrentes: 40000, vendasSemCliente: 1 });
  });

  it("despesas por categoria vêm da DRE do mês", () => {
    expect(g.despesasPorCategoria.map((d) => [d.nome, d.valor])).toEqual([["Ocupação", 150000], ["Marketing", 30000]]);
  });

  it("rankings por produto", () => {
    expect(g.maisVendidos.map((p) => [p.nome, p.pecas])).toEqual([["vestido", 2], ["blusa", 2]]);
    expect(g.maisLucrativos[0]!.nome).toBe("vestido");
  });

  it("contas a pagar × receber: parcelas do cartão caem nos meses seguintes e somam a venda", () => {
    expect(g.contas.map((c) => c.mes)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
    expect(g.contas[0]).toMatchObject({ pagar: 180000, pago: 160000, receberEstimado: 0 });
    // 400,00 em 3x: 133,33 + 133,33 + 133,34
    expect(g.contas.slice(1).map((c) => c.receberEstimado)).toEqual([13333, 13333, 13334]);
    expect(g.contas[1]!.pagar).toBe(150000);
    expect(g.temParcelado).toBe(true);
  });

  it("limita a 6 fatias juntando o resto em Outros e ignora valores negativos", () => {
    const f = limitarFatias(Array.from({ length: 9 }, (_, k) => ({ chave: `c${k}`, nome: `C${k}`, valor: (k + 1) * 100 })).concat({ chave: "neg", nome: "Neg", valor: -50 }));
    expect(f).toHaveLength(6);
    expect(f.at(-1)).toEqual({ chave: "outros", nome: "Outros (4)", valor: 100 + 200 + 300 + 400 });
    expect(f.reduce((t, x) => t + x.valor, 0)).toBe(4500);
  });
});
