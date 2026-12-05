import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { agregarEstoque, dataExcel, montarPlanilha, movimentosManuais, planilhaEmBytes, repartirDesconto, semanaExcel, type DadosExportacao } from "./exportar";
import { lerPrecificacao } from "./importar";

const dados = (): DadosExportacao => ({
  geradoEm: new Date("2026-12-05T15:00:00Z"),
  nomeLoja: "Dany Gontijo Concept",
  custosFixos: { mensalCentavos: 450000, pecasPrevistas: 150 },
  taxas: { imposto: 0.06, cartao: 0.0499, comissao: 0 },
  produtos: [
    {
      sku: "VES-01", nome: "Vestido Linho", categoria: "Vestidos", fornecedor: "Ateliê", custoCompraCentavos: 10000, freteCentavos: 500, outrosCentavos: 300,
      rateioPorPecaCentavos: 3000, custoBaseCentavos: 10800, margemDesejada: 0.2, sugeridoCentavos: 28900, praticadoCentavos: 29900, margemLucro: 0.25,
      status: "Dentro da margem", lucroCentavos: 7475, markupPercentual: 1.77, margemContribuicao: 0.53,
    },
  ],
  variantes: [
    { variante_id: "v1", sku: "VES-01-P", produto: "Vestido Linho · Areia · P", categoria: "Vestidos", minimo: 2, custoCentavos: 10800 },
    { variante_id: "v2", sku: "VES-01-M", produto: "Vestido Linho · Areia · M", categoria: "Vestidos", minimo: 1, custoCentavos: 10800 },
  ],
  movimentos: [
    { variante_id: "v1", data: "2026-12-01T13:00:00Z", tipo: "entrada", quantidade: 5, custoUnitarioCentavos: 10000, documento: "NF 10", observacao: null, pedido_id: null },
    { variante_id: "v1", data: "2026-12-02T13:00:00Z", tipo: "saida", quantidade: -2, custoUnitarioCentavos: 10800, documento: "Pedido", observacao: null, pedido_id: "p1" },
    { variante_id: "v1", data: "2026-12-03T13:00:00Z", tipo: "ajuste", quantidade: -1, custoUnitarioCentavos: null, documento: "Contagem", observacao: "defeito", pedido_id: null },
    { variante_id: "v2", data: "2026-12-01T13:00:00Z", tipo: "entrada", quantidade: 1, custoUnitarioCentavos: 10000, documento: "NF 10", observacao: null, pedido_id: null },
  ],
  vendas: [{ data: "2026-12-02T13:00:00Z", numero: 1, cliente: "Ana", sku: "VES-01-P", produto: "Vestido Linho · P · Areia", quantidade: 2, precoCentavos: 29900, descontoCentavos: 1000, modalidade: "PIX", canal: "Loja física" }],
  fornecedores: [{ codigo: null, nome: "Ateliê Ltda", fantasia: "Ateliê", documento: null, contato: null, telefone: null, email: null, endereco: null, cidade: "BH", uf: "MG", prazoDias: 30, ativo: true }],
  clientes: [{ codigo: null, nome: "Ana", documento: null, telefone: "31999990000", email: null, endereco: null, cidade: null, uf: null, criadoEm: "2026-11-30T12:00:00Z", ativo: true }],
});

describe("ajudantes", () => {
  it("data no dia de Brasília e WEEKNUM(;2) do Excel", () => {
    expect(dataExcel("2026-12-05T01:00:00Z").toISOString().slice(0, 10)).toBe("2026-12-04");
    // 2026-01-01 é quinta: semana 1 vai até domingo 04/01; segunda 05/01 é semana 2
    expect(semanaExcel(new Date(Date.UTC(2026, 0, 4)))).toBe(1);
    expect(semanaExcel(new Date(Date.UTC(2026, 0, 5)))).toBe(2);
    expect(semanaExcel(new Date(Date.UTC(2026, 11, 2)))).toBe(49);
  });
  it("reparte desconto proporcional e fecha o total", () => {
    expect(repartirDesconto([{ valorCentavos: 10000 }, { valorCentavos: 5000 }], 1000)).toEqual([666, 334]);
    expect(repartirDesconto([{ valorCentavos: 0 }], 0)).toEqual([0]);
  });
  it("estoque: entradas − saídas com ajustes no lado do sinal", () => {
    const [p, m] = agregarEstoque(dados().variantes, dados().movimentos);
    expect(p).toMatchObject({ entradas: 5, saidas: 3, saldo: 2, situacao: "REPOR", valorCentavos: 21600 });
    expect(m).toMatchObject({ saldo: 1, situacao: "REPOR" });
  });
  it("Mov. Estoque deixa as vendas de fora (já estão na aba Vendas)", () => {
    const l = movimentosManuais(dados().movimentos);
    expect(l.map((x) => [x.tipoPlanilha, x.quantidadePlanilha])).toEqual([
      ["Entrada", 5],
      ["Entrada", 1],
      ["Saída", 1],
    ]);
    expect(l[2]!.observacaoPlanilha).toBe("Ajuste de contagem · defeito");
  });
});

describe("montarPlanilha", () => {
  const wb = XLSX.read(planilhaEmBytes(montarPlanilha(dados())), { cellFormula: true, cellDates: true });
  const linhas = (n: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n]!, { header: 1, defval: null, raw: true });

  it("mesmas abas e cabeçalhos da planilha original", () => {
    expect(wb.SheetNames).toEqual(["Precificação", "Estoque", "Mov. Estoque", "Vendas", "Fornecedores", "Clientes", "Exportação"]);
    expect(linhas("Estoque")[2]).toEqual(["Código", "Produto", "Categoria", "Estoque inicial", "Entradas", "Saídas", "Saldo atual", "Estoque mínimo", "Situação", "Valor em estoque"]);
    expect(linhas("Vendas")[0]![0]).toBe("CONTROLE DE VENDAS");
  });

  it("valores e fórmulas simples", () => {
    const v = wb.Sheets["Vendas"]!;
    expect(v["I4"]).toMatchObject({ f: "F4*G4-H4", v: 588 });
    expect(v["G4"]!.v).toBe(299);
    expect(v["M4"]!.v).toBe(49);
    expect(v["N4"]!.v).toBe("dezembro");
    const e = wb.Sheets["Estoque"]!;
    expect(e["G4"]).toMatchObject({ f: "D4+E4-F4", v: 2 });
    expect(e["J4"]!.v).toBe(216);
    expect(wb.Sheets["Precificação"]!["G2"]).toMatchObject({ f: "IFERROR(E2/F2,0)", v: 30 });
  });

  it("a aba Precificação exportada volta pelo importador", () => {
    const r = lerPrecificacao(linhas("Precificação"));
    expect(r.erros).toEqual([]);
    expect(r.produtos[0]).toMatchObject({ sku: "VES-01", custo_aquisicao_centavos: 10000, frete_rateado_centavos: 500, outros_custos_centavos: 300, margem_desejada: 0.2, preco_praticado_centavos: 29900 });
    expect(r.custosFixos).toEqual({ valorMensalCentavos: 450000, pecasPrevistas: 150 });
  });
});
