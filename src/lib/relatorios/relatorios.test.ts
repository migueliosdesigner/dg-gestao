import { describe, expect, it } from "vitest";
import { calcularPedidoGravado } from "@/lib/pdv/pedidos";
import { curvaABC, resumoABC } from "./abc";
import { despesasDoMes, montarDRE, type DespesaDRE } from "./dre";
import { analisarGiro } from "./giro";
import { progressoDoMes } from "./metas";
import { deslocarMes, diasNoMes, limitesDoMes, nomeDoMes, ultimosMeses } from "./periodo";
import { agruparVendas, analisarItens, exatoDoPedido, noPeriodo, pedidoDaDevolucao, resumirVendas, serieDiaria, totais, type PedidoAnalise } from "./vendas";

const base = { taxa_pagamento_snapshot: 0, taxa_fixa_pagamento_snapshot_centavos: 0, taxa_canal_snapshot: 0, comissao_snapshot: 0, imposto_snapshot: 0, rf_snapshot: 0.1, desconto_pedido_centavos: 0, cliente_id: null, canal_id: null };
const itemA = { variante_id: "vA", produto_id: "A", descricao: "Blusa", quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 0, custo_unitario_snapshot_centavos: 4000, fixo_por_peca_snapshot_centavos: 500 };
const itemB = { variante_id: "vB", produto_id: "B", descricao: "Saia", quantidade: 1, preco_unitario_centavos: 5000, desconto_centavos: 1000, custo_unitario_snapshot_centavos: 2000, fixo_por_peca_snapshot_centavos: 500 };

// Pedido 1 (conta à mão no topo de vendas.ts): receita 22.600, impostos 1.356, taxas 1.180, CMV 10.000, MC 10.064, rateio 3.760, resultado 6.304.
const p1: PedidoAnalise = {
  ...base,
  id: "p1", numero: 1, data: "2026-12-01T13:00:00Z", status: "concluido", forma_pagamento_id: "pix", cliente_id: "c1",
  desconto_pedido_centavos: 1400, imposto_snapshot: 0.06, taxa_pagamento_snapshot: 0.03, taxa_canal_snapshot: 0.02, taxa_fixa_pagamento_snapshot_centavos: 50,
  itens: [itemA, itemB],
};
// Cancelado: não conta em nada.
const p2: PedidoAnalise = { ...base, id: "p2", numero: 2, data: "2026-12-01T15:00:00Z", status: "cancelado", forma_pagamento_id: "pix", itens: [itemA] };
// 23h30 em São Paulo do dia 2 (02h30 UTC do dia 3): receita 10.000, MC 6.000, rateio 1.500, resultado 4.500.
const p3: PedidoAnalise = { ...base, id: "p3", numero: 3, data: "2026-12-03T02:30:00Z", status: "concluido", forma_pagamento_id: "dinheiro", itens: [{ ...itemA, quantidade: 1 }] };
const pedidos = [p1, p2, p3];

describe("vendas realizadas", () => {
  it("pedido com desconto e taxas, conferido à mão e com o cálculo do PDV", () => {
    const t = totais(exatoDoPedido(p1));
    expect(t).toMatchObject({ receitaBruta: 25000, descontos: 2400, receita: 22600, impostos: 1356, taxas: 1180, cmv: 10000, margemContribuicao: 10064, rateio: 3760, resultado: 6304, pecas: 3 });
    const pdv = calcularPedidoGravado(p1, p1.itens).centavos;
    expect(pdv.receita).toBe(t.receita);
    expect(pdv.margemContribuicao).toBe(t.margemContribuicao);
    expect(pdv.resultadoEstimado).toBe(t.resultado);
  });

  it("reparte desconto e taxa fixa do pedido entre os itens pela receita de cada um", () => {
    const [a, b] = analisarItens(p1).map((x) => totais(x.exato));
    // A tem 20.000 de 24.000 (5/6): desconto 1.166,67; B tem 1/6: desconto 233,33.
    expect(a).toMatchObject({ receita: 18833, impostos: 1130, taxas: 983, margemContribuicao: 8720, rateio: 2883, resultado: 5837 });
    expect(b).toMatchObject({ receita: 3767, impostos: 226, taxas: 197, margemContribuicao: 1344, rateio: 877, resultado: 467 });
    expect(a!.margemContribuicao + b!.margemContribuicao).toBe(10064);
    expect(a!.resultado + b!.resultado).toBe(6304);
  });

  it("resume só os concluídos", () => {
    const r = resumirVendas(pedidos);
    expect(r).toMatchObject({ pedidos: 2, receita: 32600, margemContribuicao: 16064, resultado: 10804, pecas: 4, ticketMedio: 16300, pecasPorPedido: 2 });
    expect(r.mcPercentual).toBeCloseTo(16064 / 32600, 10);
    expect(resumirVendas([p2])).toMatchObject({ pedidos: 0, receita: 0, ticketMedio: null, mcPercentual: null });
  });

  it("agrupa por forma de pagamento e por produto", () => {
    const formas = agruparVendas(pedidos, (p) => ({ chave: p.forma_pagamento_id ?? "-", nome: p.forma_pagamento_id ?? "-" }));
    expect(formas.map((g) => [g.chave, g.receita, g.pedidos])).toEqual([["pix", 22600, 1], ["dinheiro", 10000, 1]]);
    const produtos = agruparVendas(pedidos, (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao }));
    expect(produtos.map((g) => [g.chave, g.receita, g.pecas, g.pedidos])).toEqual([["A", 28833, 3, 2], ["B", 3767, 1, 1]]);
    expect(produtos.reduce((t, g) => t + g.margemContribuicao, 0)).toBe(16064);
  });

  it("usa o dia de São Paulo na série diária e no filtro de período", () => {
    expect(serieDiaria(pedidos, "2026-12-01", "2026-12-03")).toEqual([
      { dia: "2026-12-01", receita: 22600, resultado: 6304, pedidos: 1 },
      { dia: "2026-12-02", receita: 10000, resultado: 4500, pedidos: 1 },
      { dia: "2026-12-03", receita: 0, resultado: 0, pedidos: 0 },
    ]);
    expect(noPeriodo(pedidos, "2026-12-02", "2026-12-02").map((p) => p.id)).toEqual(["p3"]);
  });

  it("pedido sem receita (brinde) leva a taxa fixa inteira no primeiro item", () => {
    const brinde: PedidoAnalise = { ...p3, id: "b", taxa_fixa_pagamento_snapshot_centavos: 100, itens: [{ ...itemA, quantidade: 1, preco_unitario_centavos: 0 }, { ...itemB, preco_unitario_centavos: 0, desconto_centavos: 0 }] };
    const [a, b] = analisarItens(brinde).map((x) => totais(x.exato));
    expect(a!.taxas).toBe(100);
    expect(b!.taxas).toBe(0);
    expect(totais(exatoDoPedido(brinde)).margemContribuicao).toBe(-100 - 4000 - 2000);
  });
});

describe("curva ABC", () => {
  it("segue o exemplo da planilha: 45% A, 72% A, 88% B, 95% B, 100% C", () => {
    const l = curvaABC([7, 45, 16, 27, 5], (v) => v);
    expect(l.map((x) => [x.valor, x.classe])).toEqual([[45, "A"], [27, "A"], [16, "B"], [7, "B"], [5, "C"]]);
    expect(l[2]!.acumulado).toBeCloseTo(0.88, 12);
    expect(resumoABC(l).A).toMatchObject({ itens: 2, valor: 72 });
  });

  it("o primeiro é sempre A, mesmo acima de 80%", () => {
    expect(curvaABC([90, 6, 4], (v) => v).map((x) => x.classe)).toEqual(["A", "C", "C"]);
  });

  it("valores zerados ou negativos ficam em C sem participação", () => {
    const l = curvaABC([-5, 10, 0], (v) => v);
    expect(l.map((x) => [x.valor, x.classe, x.participacao])).toEqual([[10, "A", 1], [0, "C", 0], [-5, "C", 0]]);
  });

  it("empate desempata pelo nome", () => {
    const l = curvaABC([{ n: "b", v: 5 }, { n: "a", v: 5 }], (x) => x.v, (x) => x.n);
    expect(l.map((x) => x.item.n)).toEqual(["a", "b"]);
  });
});

const despesas: DespesaDRE[] = [
  { descricao: "Aluguel", valorCentavos: 150000, periodicidade: "mensal", tipo: "fixa", ativa: true, dataReferencia: "2026-01-01", categoria: "Ocupação" },
  { descricao: "Contador", valorCentavos: 120000, periodicidade: "anual", tipo: "fixa", ativa: true, dataReferencia: "2026-01-01", categoria: "Serviços" },
  { descricao: "Antiga", valorCentavos: 50000, periodicidade: "mensal", tipo: "fixa", ativa: false, dataReferencia: "2026-01-01", categoria: "Ocupação" },
  { descricao: "Anúncio", valorCentavos: 30000, periodicidade: "unica", tipo: "variavel", ativa: true, dataReferencia: "2026-12-10", categoria: "Marketing" },
  { descricao: "Anúncio antigo", valorCentavos: 20000, periodicidade: "unica", tipo: "fixa", ativa: true, dataReferencia: "2026-11-05", categoria: "Marketing" },
  { descricao: "Sacolas", valorCentavos: 1200, periodicidade: "semanal", tipo: "variavel", ativa: true, dataReferencia: "2026-01-01", categoria: null },
];

describe("DRE do mês", () => {
  it("despesas do mês: fixas convertidas para mês, únicas só no mês da data, inativas fora", () => {
    // fixas: 150.000 + 120.000 ÷ 12 = 160.000 · outras: 30.000 + 1.200 × 52 ÷ 12 (5.200) = 35.200
    expect(despesasDoMes(despesas, "2026-12")).toEqual({
      fixas: 160000,
      outras: 35200,
      total: 195200,
      porCategoria: [
        { categoria: "Ocupação", centavos: 150000 },
        { categoria: "Marketing", centavos: 30000 },
        { categoria: "Serviços", centavos: 10000 },
        { categoria: "Sem categoria", centavos: 5200 },
      ],
    });
    expect(despesasDoMes(despesas, "2026-11").outras).toBe(25200);
  });

  it("despesa recorrente não entra em meses antes de começar", () => {
    const nova: DespesaDRE = { descricao: "Internet", valorCentavos: 10000, periodicidade: "mensal", tipo: "fixa", ativa: true, dataReferencia: "2026-12-06", categoria: null };
    expect(despesasDoMes([nova], "2026-11").total).toBe(0);
    expect(despesasDoMes([nova], "2026-12").fixas).toBe(10000);
    expect(despesasDoMes([nova], "2027-01").fixas).toBe(10000);
  });

  it("resultado = margem de contribuição − despesas do mês", () => {
    const d = montarDRE(pedidos, despesas, "2026-12");
    expect(d.vendas.receita).toBe(32600);
    expect(d.vendas.margemContribuicao).toBe(16064);
    expect(d.resultado).toBe(16064 - 195200);
    expect(d.resultadoPercentual).toBeCloseTo(-179136 / 32600, 10);
    expect(montarDRE(pedidos, [], "2026-11")).toMatchObject({ resultado: 0, resultadoPercentual: null });
  });
});

describe("giro de estoque", () => {
  const produto = { sku: "", categoria: null, ativo: true, precoCentavos: 5000 };
  const linhas = analisarGiro({
    produtos: [
      { ...produto, id: "X", nome: "X", custoCentavos: 1000, saldo: 6 },
      { ...produto, id: "Y", nome: "Y", custoCentavos: 2000, saldo: 3 },
      { ...produto, id: "Z", nome: "Z", custoCentavos: null, saldo: 0 },
    ],
    movimentos: [
      { produto_id: "X", quantidade: 10, dia: "2026-10-01" },
      { produto_id: "X", quantidade: -3, dia: "2026-11-20" },
      { produto_id: "X", quantidade: -1, dia: "2026-12-01" },
      { produto_id: "Y", quantidade: 3, dia: "2026-09-01" },
    ],
    vendas: new Map([["X", { pecas: 4, ultimaVenda: "2026-12-01" }]]),
    de: "2026-11-06",
    hoje: "2026-12-05",
  });

  it("estoque médio, giro e cobertura em 30 dias", () => {
    // inicial = 6 − (−4) = 10; médio = 8; giro = 4 ÷ 8; cobertura = 6 ÷ (4 ÷ 30) = 45 dias
    expect(linhas[0]).toMatchObject({ estoqueInicial: 10, estoqueMedio: 8, giro: 0.5, coberturaDias: 45, diasParado: 4, parada: false, valorParadoCentavos: 0 });
  });

  it("sem venda conta os dias desde o primeiro movimento e marca como parada", () => {
    expect(linhas[1]).toMatchObject({ vendidas: 0, giro: 0, coberturaDias: null, diasParado: 95, parada: true, valorParadoCentavos: 6000 });
  });

  it("produto sem estoque e sem movimento não é parado nem tem giro", () => {
    expect(linhas[2]).toMatchObject({ giro: null, coberturaDias: null, diasParado: null, parada: false });
  });
});

describe("meta e ponto de equilíbrio do mês", () => {
  it("mês corrente: projeção linear, PE e ritmo diário", () => {
    const r = progressoDoMes({ mes: "2026-12", hoje: "2026-12-05", receitaCentavos: 100000, despesasMesCentavos: 195200, mcPercentual: 0.4, metaCentavos: 600000 });
    // PE = 195.200 ÷ 0,40 = 488.000 · projeção = 100.000 ÷ 5 × 31 = 620.000 · ritmo = 500.000 ÷ 27 dias (5 a 31)
    expect(r).toMatchObject({ diasNoMes: 31, diasDecorridos: 5, projecaoCentavos: 620000, pontoEquilibrioCentavos: 488000, faltaPECentavos: 388000, faltaMetaCentavos: 500000, ritmoMetaDiaCentavos: 18519 });
    expect(r.progressoPE).toBeCloseTo(100000 / 488000, 12);
    expect(r.progressoMeta).toBeCloseTo(1 / 6, 12);
  });

  it("último dia do mês ainda tem um dia para vender", () => {
    const r = progressoDoMes({ mes: "2026-12", hoje: "2026-12-31", receitaCentavos: 550000, despesasMesCentavos: 0, mcPercentual: 0.4, metaCentavos: 600000 });
    expect(r).toMatchObject({ projecaoCentavos: 550000, ritmoMetaDiaCentavos: 50000, pontoEquilibrioCentavos: 0, progressoPE: 1 });
  });

  it("mês fechado e mês futuro", () => {
    expect(progressoDoMes({ mes: "2026-11", hoje: "2026-12-05", receitaCentavos: 50000, despesasMesCentavos: 1000, mcPercentual: null, metaCentavos: null })).toMatchObject({
      diasDecorridos: 30, projecaoCentavos: 50000, pontoEquilibrioCentavos: null, progressoPE: null, metaCentavos: null, ritmoMetaDiaCentavos: null,
    });
    expect(progressoDoMes({ mes: "2027-01", hoje: "2026-12-05", receitaCentavos: 0, despesasMesCentavos: 1000, mcPercentual: -0.1, metaCentavos: 310000 })).toMatchObject({
      diasDecorridos: 0, projecaoCentavos: 0, pontoEquilibrioCentavos: null, ritmoMetaDiaCentavos: 10000,
    });
  });
});

describe("meses", () => {
  it("navega entre meses e anos", () => {
    expect(deslocarMes("2026-01", -1)).toBe("2025-12");
    expect(deslocarMes("2026-12", 1)).toBe("2027-01");
    expect(ultimosMeses("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(diasNoMes("2028-02")).toBe(29);
    expect(limitesDoMes("2026-11")).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(nomeDoMes("2026-12")).toBe("dezembro de 2026");
    expect(nomeDoMes("2026-03", true)).toBe("mar/26");
  });
});

describe("alertas por data", () => {
  it("aniversários dos próximos 7 dias, virando o ano e com 29/02", async () => {
    const { aniversariantes, proximoAniversario } = await import("./alertas");
    expect(proximoAniversario("1990-02-29", "2027-02-01")).toBe("2027-02-28");
    expect(proximoAniversario("1990-02-29", "2028-02-01")).toBe("2028-02-29");
    expect(proximoAniversario("1985-01-02", "2026-12-28")).toBe("2027-01-02");
    const lista = aniversariantes(
      [
        { id: "1", nome: "Ana", data_nascimento: "1985-01-02", ativo: true },
        { id: "2", nome: "Bia", data_nascimento: "1990-12-28", ativo: true },
        { id: "3", nome: "Cris", data_nascimento: "1990-01-04", ativo: true },
        { id: "4", nome: "Duda", data_nascimento: "1990-12-30", ativo: false },
        { id: "5", nome: "Eva", data_nascimento: null, ativo: true },
      ],
      "2026-12-28",
    );
    // 28/12 (hoje) até 03/01: Cris (04/01) fica de fora.
    expect(lista.map((a) => [a.nome, a.emDias])).toEqual([["Bia", 0], ["Ana", 5]]);
  });

  it("tarefa atrasada: não feita e com prazo antes de hoje (no dia de São Paulo)", async () => {
    const { tarefasAtrasadas } = await import("./alertas");
    const t = [
      { id: "a", status: "a_fazer", inicio: "2026-12-04T15:00:00Z", fim: null },
      { id: "b", status: "feito", inicio: "2026-12-01T15:00:00Z", fim: null },
      { id: "c", status: "fazendo", inicio: "2026-12-01T15:00:00Z", fim: "2026-12-06T15:00:00Z" },
      // 01h UTC do dia 5 = 22h do dia 4 em São Paulo: atrasada no dia 5.
      { id: "d", status: "a_fazer", inicio: "2026-12-05T01:00:00Z", fim: null },
      { id: "e", status: "a_fazer", inicio: "2026-12-05T12:00:00Z", fim: null },
    ];
    expect(tarefasAtrasadas(t, "2026-12-05").map((x) => x.id)).toEqual(["a", "d"]);
  });
});

describe("painel do mês", () => {
  it("junta vendas, DRE, meta, alertas e peças paradas", async () => {
    const { montarPainel, inicioDosDadosDoPainel } = await import("./painel");
    expect(inicioDosDadosDoPainel("2026-12", "2026-12-05")).toBe("2026-07-01");
    expect(inicioDosDadosDoPainel("2027-12", "2027-01-15")).toBe("2026-10-18");
    const novembro: PedidoAnalise = { ...p3, id: "p4", data: "2026-11-10T15:00:00Z", itens: [{ ...itemA, quantidade: 2 }] };
    const produto = { sku: "", categoria: null, ativo: true, precoCentavos: 10000 };
    const painel = montarPainel({
      hoje: "2026-12-05",
      mes: "2026-12",
      pedidos: [...pedidos, novembro],
      produtos: [
        { ...produto, id: "A", nome: "Blusa", custoCentavos: 4000, saldo: 5, status: "acima_margem" },
        { ...produto, id: "B", nome: "Saia", custoCentavos: 2000, saldo: 2, status: "prejuizo" },
        { ...produto, id: "C", nome: "Casaco", custoCentavos: 9000, saldo: 1, status: "abaixo_margem" },
        { ...produto, id: "D", nome: "Inativo", custoCentavos: 1000, saldo: 0, status: "prejuizo", ativo: false },
      ],
      variantes: [
        { produto_id: "A", saldo: 5, estoque_minimo: 2, ativo: true },
        { produto_id: "B", saldo: 2, estoque_minimo: 2, ativo: true },
        { produto_id: "C", saldo: 1, estoque_minimo: 0, ativo: true },
        { produto_id: "C", saldo: 0, estoque_minimo: 0, ativo: true },
        { produto_id: "D", saldo: 0, estoque_minimo: 3, ativo: true },
      ],
      movimentos: [{ produto_id: "C", quantidade: 1, dia: "2026-08-01" }],
      ultimaVenda: { A: "2026-12-02", B: "2026-12-01" },
      despesas,
      metas: [{ mes: "2026-12", faturamentoCentavos: 600000 }],
      nomes: { formas: { pix: "Pix" }, canais: {} },
      clientes: [{ id: "c", nome: "Bia", data_nascimento: "1990-12-08", ativo: true }],
      tarefas: [{ id: "t", titulo: "Repor", status: "a_fazer", inicio: "2026-12-03T12:00:00Z", fim: null }],
      reajustesPendentes: 2,
    });
    expect(painel.atual).toMatchObject({ receita: 32600, pedidos: 2 });
    // Novembro: 2 × 100,00 sem taxas → receita 20.000.
    expect(painel.anterior.receita).toBe(20000);
    expect(painel.variacaoReceita).toBeCloseTo(32600 / 20000 - 1, 12);
    expect(painel.dre.resultado).toBe(16064 - 195200);
    expect(painel.fonteMC).toBe("mes");
    expect(painel.progresso.metaCentavos).toBe(600000);
    expect(painel.progresso.pontoEquilibrioCentavos).toBe(Math.round(195200 / (16064 / 32600)));
    expect(painel.dias).toHaveLength(5);
    expect(painel.porForma.map((g) => [g.nome, g.receita])).toEqual([["Pix", 22600], ["Forma removida", 10000]]);
    expect(painel.porCanal.map((g) => g.nome)).toEqual(["Sem canal"]);
    expect(painel.meses.map((m) => m.mes)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(painel.meses[4]).toEqual({ mes: "2026-11", receita: 20000, resultado: 12000 - 160000 - 25200, pedidos: 1 });
    expect(painel.meses[0]!.pedidos).toBe(0);
    expect(painel.maisVendidos.map((g) => g.chave)).toEqual(["A", "B"]);
    expect(painel.paradas.map((g) => [g.id, g.diasParado, g.valorParadoCentavos])).toEqual([["C", 126, 9000]]);
    expect(painel.alertas).toMatchObject({ variantesRepor: 1, variantesSemEstoque: 1, reajustesPendentes: 2, prejuizo: 1, abaixoMargem: 1, semPreco: 0 });
    expect(painel.alertas.tarefasAtrasadas.map((t) => t.id)).toEqual(["t"]);
    expect(painel.alertas.aniversariantes.map((a) => [a.nome, a.emDias])).toEqual([["Bia", 3]]);
  });

  it("sem vendas no mês usa a MC% dos 3 meses anteriores no ponto de equilíbrio", async () => {
    const { montarPainel } = await import("./painel");
    const p = montarPainel({
      hoje: "2027-01-05", mes: "2027-01", pedidos, produtos: [], variantes: [], movimentos: [], ultimaVenda: {}, despesas: [], metas: [],
      nomes: { formas: {}, canais: {} }, clientes: [], tarefas: [], reajustesPendentes: 0,
    });
    expect(p.atual.receita).toBe(0);
    expect(p.fonteMC).toBe("tres_meses");
    expect(p.mcUsada).toBeCloseTo(16064 / 32600, 12);
    expect(p.variacaoReceita).toBe(-1);
  });
});

describe("devoluções", () => {
  const original: PedidoAnalise = { ...p1, itens: [{ ...itemA, id: "iA" }, { ...itemB, id: "iB" }] };

  it("devolver 1 das 2 blusas do pedido 1 desfaz metade da parte da blusa, sem a taxa fixa", () => {
    // Blusa no pedido: receita 18.833,33 → metade 9.416,67; impostos 6% = 565; taxas 5% = 470,83 (a fixa não volta);
    // CMV 4.000 volta (peça boa); MC = −9.416,67 + 565 + 470,83 + 4.000 = −4.380,83; rateio = −941,67 − 500 = −1.441,67
    const dev = pedidoDaDevolucao(original, { data: "2026-12-05T15:00:00Z", itens: [{ pedido_item_id: "iA", quantidade: 1, voltou_estoque: true }] });
    expect(dev.data).toBe("2026-12-05T15:00:00Z");
    expect(totais(exatoDoPedido(dev))).toMatchObject({ receita: -9417, devolucoes: 9417, impostos: -565, taxas: -471, cmv: -4000, margemContribuicao: -4381, rateio: -1442, pecas: -1 });
  });

  it("peça com defeito: o custo não volta", () => {
    const dev = pedidoDaDevolucao(original, { data: "2026-12-05T15:00:00Z", itens: [{ pedido_item_id: "iA", quantidade: 1, voltou_estoque: false }] });
    expect(totais(exatoDoPedido(dev))).toMatchObject({ receita: -9417, cmv: 0, margemContribuicao: -8381 });
  });

  it("devolução total zera a receita e não conta como pedido", () => {
    const dev = pedidoDaDevolucao(original, { data: "2026-12-05T15:00:00Z", itens: [{ pedido_item_id: "iA", quantidade: 2, voltou_estoque: true }, { pedido_item_id: "iB", quantidade: 1, voltou_estoque: true }] });
    const r = resumirVendas([original, dev]);
    expect(r).toMatchObject({ pedidos: 1, receita: 0, cmv: 0, pecas: 0, devolucoes: 22600 });
    // Sobra só a taxa fixa (50), que a operadora não devolve
    expect(r.taxas).toBe(50);
    expect(agruparVendas([dev], (p) => ({ chave: p.forma_pagamento_id ?? "-", nome: "" }))[0]!.pedidos).toBe(0);
  });

  it("DRE fecha: receita bruta − descontos − devoluções = receita de vendas", () => {
    // Pedido 1: bruta 23.600, descontos 1.000 (receita 22.600). Devolver 1 blusa (9.416,67) não mexe na bruta nem nos descontos.
    const dev = pedidoDaDevolucao(original, { data: "2026-12-05T15:00:00Z", itens: [{ pedido_item_id: "iA", quantidade: 1, voltou_estoque: true }] });
    const r = resumirVendas([original, dev]);
    expect(r.receitaBruta).toBe(resumirVendas([original]).receitaBruta);
    expect(r.descontos).toBe(resumirVendas([original]).descontos);
    expect(r.receitaBruta - r.descontos - r.devolucoes).toBe(r.receita);
  });
});
