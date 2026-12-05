import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import type { PedidoAnalise } from "@/lib/relatorios/vendas";
import { inicioDaSemana, inicioDosDadosDaPlanilha, montarAnalisePlanilha, type EntradaAnalisePlanilha } from "./analise";
import { comprasPorMes, montarPlanilha, planilhaEmBytes, vendasPorModalidade, type DadosExportacao } from "./exportar";

// Mesmos pedidos de src/lib/relatorios/relatorios.test.ts (contas feitas à mão lá).
const base = { taxa_pagamento_snapshot: 0, taxa_fixa_pagamento_snapshot_centavos: 0, taxa_canal_snapshot: 0, comissao_snapshot: 0, imposto_snapshot: 0, rf_snapshot: 0.1, desconto_pedido_centavos: 0, cliente_id: null, canal_id: null };
const itemA = { variante_id: "vA", produto_id: "A", descricao: "Blusa", quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 0, custo_unitario_snapshot_centavos: 4000, fixo_por_peca_snapshot_centavos: 500 };
const itemB = { variante_id: "vB", produto_id: "B", descricao: "Saia", quantidade: 1, preco_unitario_centavos: 5000, desconto_centavos: 1000, custo_unitario_snapshot_centavos: 2000, fixo_por_peca_snapshot_centavos: 500 };
// 01/12: receita 22.600, MC 10.064, resultado 6.304, 3 peças.
const p1: PedidoAnalise = {
  ...base, id: "p1", numero: 1, data: "2026-12-01T13:00:00Z", status: "concluido", forma_pagamento_id: "pix", cliente_id: "c1",
  desconto_pedido_centavos: 1400, imposto_snapshot: 0.06, taxa_pagamento_snapshot: 0.03, taxa_canal_snapshot: 0.02, taxa_fixa_pagamento_snapshot_centavos: 50,
  itens: [itemA, itemB],
};
const p2: PedidoAnalise = { ...base, id: "p2", numero: 2, data: "2026-12-01T15:00:00Z", status: "cancelado", forma_pagamento_id: "pix", itens: [itemA] };
// 02/12 23h30 em São Paulo: receita 10.000, MC 6.000.
const p3: PedidoAnalise = { ...base, id: "p3", numero: 3, data: "2026-12-03T02:30:00Z", status: "concluido", forma_pagamento_id: "dinheiro", itens: [{ ...itemA, quantidade: 1 }] };
// 10/11: 2 × 100,00 sem taxas → receita 20.000, MC 12.000.
const p4: PedidoAnalise = { ...p3, id: "p4", numero: 4, data: "2026-11-10T15:00:00Z", itens: [{ ...itemA, quantidade: 2 }] };
// Dezembro do ano passado: fora dos 12 meses e do ano.
const p5: PedidoAnalise = { ...p3, id: "p5", numero: 5, data: "2025-12-20T15:00:00Z" };

const produto = { categoria: null, ativo: true, precoCentavos: 10000 };
const entrada = (): EntradaAnalisePlanilha => ({
  hoje: "2026-12-05",
  pedidos: [p1, p2, p3, p4, p5],
  produtos: [
    { ...produto, id: "A", sku: "BLU", nome: "Blusa", custoCentavos: 4000, saldo: 5, status: "acima_margem" },
    { ...produto, id: "B", sku: "SAI", nome: "Saia", custoCentavos: 2000, saldo: 2, status: "prejuizo" },
    { ...produto, id: "C", sku: "CAS", nome: "Casaco", custoCentavos: 9000, saldo: 1, status: "abaixo_margem" },
    { ...produto, id: "D", sku: "INA", nome: "Inativo", custoCentavos: 1000, saldo: 0, status: "prejuizo", ativo: false },
  ],
  variantes: [
    { produto_id: "A", sku: "BLU-P", tamanho: "P", cor: null, saldo: 5, estoque_minimo: 2, ativo: true },
    { produto_id: "B", sku: "SAI-M", tamanho: "M", cor: "Preta", saldo: 2, estoque_minimo: 2, ativo: true },
    { produto_id: "C", sku: "CAS-P", tamanho: "P", cor: null, saldo: 1, estoque_minimo: 0, ativo: true },
    { produto_id: "C", sku: "CAS-G", tamanho: "G", cor: null, saldo: 0, estoque_minimo: 0, ativo: true },
    { produto_id: "D", sku: "INA-U", tamanho: null, cor: null, saldo: 0, estoque_minimo: 3, ativo: true },
  ],
  movimentos: [{ produto_id: "C", quantidade: 1, dia: "2026-08-01" }],
  ultimaVenda: { A: "2026-12-02", B: "2026-12-01" },
  despesas: [{ descricao: "Aluguel", valorCentavos: 100000, periodicidade: "mensal", tipo: "fixa", ativa: true, dataReferencia: "2026-01-01", categoria: null }],
  metas: [
    { mes: "2026-12", faturamentoCentavos: 600000, pecas: 30, observacoes: "Natal" },
    { mes: "2027-01", faturamentoCentavos: 400000 },
    { mes: "2025-06", faturamentoCentavos: 100000 },
  ],
  nomes: { formas: { pix: "Pix", dinheiro: "Dinheiro" }, canais: {} },
  clientes: [{ id: "c", nome: "Bia", data_nascimento: "1990-12-08", ativo: true }],
  tarefas: [{ id: "t", titulo: "Repor vitrine", status: "a_fazer", inicio: "2026-12-03T12:00:00Z", fim: null }],
  reajustesPendentes: 2,
});

describe("análise para a planilha", () => {
  const a = montarAnalisePlanilha(entrada());

  it("datas de apoio", () => {
    // 05/12/2026 é sábado; a semana começa na segunda 30/11.
    expect(inicioDaSemana("2026-12-05")).toBe("2026-11-30");
    expect(inicioDaSemana("2026-11-30")).toBe("2026-11-30");
    expect(inicioDaSemana("2026-12-06")).toBe("2026-11-30");
    expect(inicioDosDadosDaPlanilha("2026-12-05")).toBe("2026-01-01");
    expect(inicioDosDadosDaPlanilha("2027-03-10")).toBe("2026-04-01");
  });

  it("vendas de hoje, da semana, do mês e do ano (só concluídas)", () => {
    expect(a.periodos.hoje).toMatchObject({ receita: 0, pedidos: 0 });
    expect(a.periodos.semana).toMatchObject({ receita: 32600, pedidos: 2, pecas: 4 });
    expect(a.periodos.mes).toMatchObject({ receita: 32600, pedidos: 2, ticketMedio: 16300 });
    // Ano: dezembro + novembro; o pedido de dezembro de 2025 fica de fora.
    expect(a.periodos.ano).toMatchObject({ receita: 52600, pedidos: 3, pecas: 6 });
  });

  it("DRE do primeiro mês com venda nos 12 meses até o atual", () => {
    expect(a.dres.map((d) => d.mes)).toEqual(["2026-11", "2026-12"]);
    expect(a.dres.map((d) => d.resultado)).toEqual([12000 - 100000, 10064 + 6000 - 100000]);
  });

  it("curva ABC de 12 meses por faturamento", () => {
    // Blusa: 18.833 (p1) + 10.000 (p3) + 20.000 (p4) = 48.833; Saia: 3.767. Total 52.600.
    expect(a.abc).toMatchObject({ de: "2026-01-01", ate: "2026-12-05" });
    expect(a.abc.linhas.map((l) => [l.item.nome, l.valor, l.classe])).toEqual([["Blusa", 48833, "A"], ["Saia", 3767, "C"]]);
    expect(a.abc.linhas[0]!.participacao).toBeCloseTo(48833 / 52600, 12);
  });

  it("giro com a peça parada primeiro e a última venda", () => {
    expect(a.giro.map((g) => [g.id, g.parada, g.ultimaVenda])).toEqual([["C", true, null], ["A", false, "2026-12-02"], ["B", false, "2026-12-01"]]);
    expect(a.giro[0]!.diasParado).toBe(126);
  });

  it("metas: 12 meses e os meses futuros com meta", () => {
    expect(a.metas.map((m) => m.mes)).toEqual([...Array.from({ length: 12 }, (_, k) => `2026-${String(k + 1).padStart(2, "0")}`), "2027-01"]);
    expect(a.metas.find((m) => m.mes === "2026-12")).toEqual({ mes: "2026-12", metaCentavos: 600000, realizadoCentavos: 32600, atingimento: 32600 / 600000, faltaCentavos: 567400, metaPecas: 30, pecasVendidas: 4, observacoes: "Natal" });
    expect(a.metas.find((m) => m.mes === "2026-11")).toMatchObject({ metaCentavos: null, realizadoCentavos: 20000, atingimento: null, faltaCentavos: null });
    expect(a.metas.at(-1)).toMatchObject({ mes: "2027-01", metaCentavos: 400000, realizadoCentavos: 0, faltaCentavos: 400000 });
  });

  it("alertas item por item, na mesma ordem do dashboard", () => {
    expect(a.produtosAtivos).toBe(3);
    expect(a.alertas.map((x) => [x.tipo, x.codigo, x.item])).toEqual([
      ["Sem estoque", "CAS-G", "Casaco · G"],
      ["Repor estoque", "SAI-M", "Saia · Preta · M"],
      ["Preço com prejuízo", "SAI", "Saia"],
      ["Abaixo da margem", "CAS", "Casaco"],
      ["Peça parada", "CAS", "Casaco"],
      ["Reajuste pendente", null, "2 sugestão(ões) de preço"],
      ["Tarefa atrasada", null, "Repor vitrine"],
      ["Aniversário", null, "Bia"],
    ]);
    expect(a.alertas[0]!.detalhe).toBe("Saldo 0, mínimo 0");
    expect(a.alertas[4]!.detalhe).toBe("126 dias sem vender, 1 em estoque");
    expect(a.alertas[6]!.detalhe).toBe("Prazo 03/12/2026");
    expect(a.alertas[7]!.detalhe).toBe("08/12/2026 (em 3 dias)");
  });
});

describe("abas de análise na planilha", () => {
  const dados: DadosExportacao = {
    geradoEm: new Date("2026-12-05T15:00:00Z"),
    nomeLoja: "Dany Gontijo Concept",
    custosFixos: { mensalCentavos: 100000, pecasPrevistas: 100 },
    taxas: { imposto: 0.06, cartao: 0.03, comissao: 0 },
    produtos: [],
    variantes: [{ variante_id: "v1", sku: "BLU-P", produto: "Blusa · P", categoria: null, minimo: 2, custoCentavos: 4000 }],
    movimentos: [
      { variante_id: "v1", data: "2026-11-05T13:00:00Z", tipo: "entrada", quantidade: 5, custoUnitarioCentavos: 3800, documento: "NF 1", observacao: null, pedido_id: null },
      { variante_id: "v1", data: "2026-12-01T02:30:00Z", tipo: "entrada", quantidade: 2, custoUnitarioCentavos: 4000, documento: "NF 2", observacao: null, pedido_id: null },
      { variante_id: "v1", data: "2026-12-01T13:00:00Z", tipo: "saida", quantidade: -2, custoUnitarioCentavos: 4000, documento: "Pedido", observacao: null, pedido_id: "p1" },
      { variante_id: "v1", data: "2026-12-02T13:00:00Z", tipo: "ajuste", quantidade: 1, custoUnitarioCentavos: null, documento: "Contagem", observacao: null, pedido_id: null },
    ],
    vendas: [
      { data: "2026-12-01T13:00:00Z", numero: 1, cliente: null, sku: "BLU-P", produto: "Blusa", quantidade: 2, precoCentavos: 10000, descontoCentavos: 1167, modalidade: "Pix", canal: null },
      { data: "2026-11-10T15:00:00Z", numero: 4, cliente: null, sku: "BLU-P", produto: "Blusa", quantidade: 2, precoCentavos: 10000, descontoCentavos: 0, modalidade: "Dinheiro", canal: null },
      { data: "2026-12-03T02:30:00Z", numero: 3, cliente: null, sku: "BLU-P", produto: "Blusa", quantidade: 1, precoCentavos: 10000, descontoCentavos: 0, modalidade: "Dinheiro", canal: null },
    ],
    fornecedores: [],
    clientes: [],
    analise: montarAnalisePlanilha(entrada()),
  };

  it("compras por mês e vendas por modalidade", () => {
    // 01/12 02h30 UTC é 30/11 23h30 em São Paulo: conta em novembro. Ajustes e vendas não são compras.
    expect([...comprasPorMes(dados.movimentos)]).toEqual([["2026-11", 5 * 3800 + 2 * 4000]]);
    expect(vendasPorModalidade(dados.vendas, "2026-12")).toEqual([
      { nome: "Dinheiro", total: 30000, mes: 10000 },
      { nome: "Pix", total: 18833, mes: 18833 },
    ]);
  });

  const wb = XLSX.read(planilhaEmBytes(montarPlanilha(dados)), { cellDates: true, cellNF: true });
  const celula = (aba: string, ref: string) => wb.Sheets[aba]?.[ref]?.v;

  it("abas na ordem da planilha original", () => {
    expect(wb.SheetNames).toEqual(["Precificação", "Estoque", "Mov. Estoque", "Vendas", "Fornecedores", "Clientes", "Painel de Vendas", "DRE", "Dashboard Executivo", "Curva ABC", "Metas", "Giro Estoque", "Alertas", "Exportação"]);
  });

  it("Painel de Vendas", () => {
    expect(celula("Painel de Vendas", "A1")).toBe("PAINEL DE VENDAS");
    expect(["A3", "B3"].map((r) => celula("Painel de Vendas", r))).toEqual(["Indicador", "Resultado"]);
    expect(["A4", "B4", "A5", "B5", "B6", "B7", "B8"].map((r) => celula("Painel de Vendas", r))).toEqual(["Vendas de hoje", 0, "Vendas da semana", 326, 326, 526, 163]);
    expect(wb.Sheets["Painel de Vendas"]!["B5"]!.z).toBe('"R$" #,##0.00');
    expect(["A10", "A11", "B11", "C11", "A12", "B12"].map((r) => celula("Painel de Vendas", r))).toEqual(["Modalidade", "Dinheiro", 300, 100, "Pix", 188.33]);
    expect(["A14", "B14", "C14"].map((r) => celula("Painel de Vendas", r))).toEqual(["Realizado do mês", "Projetado do mês", "Meta do mês"]);
    // Projeção: 32.600 ÷ 5 dias × 31 = 202.120. Meta 6.000,00.
    expect(["A15", "B15", "C15", "D15"].map((r) => celula("Painel de Vendas", r))).toEqual([326, 2021.2, 6000, 32600 / 600000]);
  });

  it("DRE, Dashboard Executivo, Curva ABC, Metas, Giro e Alertas", () => {
    expect(["A3", "B3", "C3"].map((r) => celula("DRE", r))).toEqual(["Indicador", "nov/26", "dez/26*"]);
    expect(["A4", "C4", "A5", "C5", "C6", "A10", "C10"].map((r) => celula("DRE", r))).toEqual(["Receita Bruta", 350, "(−) Descontos", -24, 326, "Margem de contribuição", 160.64]);
    expect(["A12", "B12", "C12", "C13"].map((r) => celula("DRE", r))).toEqual(["(−) Despesas fixas", -1000, -1000, 0]);
    expect(["A14", "B14", "C14"].map((r) => celula("DRE", r))).toEqual(["Resultado do mês", -880, -839.36]);
    expect(["A22", "B22", "C22"].map((r) => celula("DRE", r))).toEqual(["Compras de mercadoria (entradas)", 270, 0]);
    // Estoque a custo: saldo 5 + 2 − 2 + 1 = 6 peças × 40,00.
    expect(["A24", "B24"].map((r) => celula("DRE", r))).toEqual(["Estoque atual (a custo)", 240]);

    expect(["A3", "D3", "G3"].map((r) => celula("Dashboard Executivo", r))).toEqual(["Indicador", "TOP 5 RENTÁVEIS", "MENOR RENTABILIDADE"]);
    expect(["A4", "B4", "A7", "B7", "D4", "G4"].map((r) => celula("Dashboard Executivo", r))).toEqual(["Faturamento do mês", 326, "Estoque (a custo)", 240, "Blusa", "Nenhum produto com prejuízo no mês"]);

    expect(["A3", "B3", "C3", "D3", "E3", "F3"].map((r) => celula("Curva ABC", r))).toEqual(["Produto", "Faturamento", "% Part.", "Acum.", "Classe", "Obs"]);
    expect(["A4", "B4", "E4", "A5", "E5"].map((r) => celula("Curva ABC", r))).toEqual(["Blusa", 488.33, "A", "Saia", "C"]);

    expect(celula("Metas", "A1")).toBe("METAS COMERCIAIS");
    expect(["A15", "B15", "C15", "D15"].map((r) => celula("Metas", r))).toEqual(["dezembro de 2026 (em andamento)", 6000, 326, 32600 / 600000]);

    expect(["A4", "L4", "M4"].map((r) => celula("Giro Estoque", r))).toEqual(["CAS", "PARADA", 90]);
    expect(["A4", "B4", "C4"].map((r) => celula("Alertas", r))).toEqual(["Sem estoque", "CAS-G", "Casaco · G"]);
  });
});
