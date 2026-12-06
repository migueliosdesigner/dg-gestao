import { describe, expect, it } from "vitest";
import { esquemaCliente, esquemaTarefa, esquemaVenda, tarefaParaLinha } from "./operacao";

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

describe("venda", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const base = { chave: id, forma_pagamento_id: id, itens: [{ variante_id: id, quantidade: 2, preco_unitario_centavos: 10000, desconto_centavos: 1000 }] };
  it("aceita e preenche padrões", () => {
    expect(esquemaVenda.parse(base)).toMatchObject({ canal_id: null, cliente_id: null, desconto_pedido_centavos: 0, permitir_estoque_negativo: false });
  });
  it("recusa desconto do pedido maior que o total (190,00)", () => {
    expect(esquemaVenda.safeParse({ ...base, desconto_pedido_centavos: 19000 }).success).toBe(true);
    expect(esquemaVenda.safeParse({ ...base, desconto_pedido_centavos: 19001 }).success).toBe(false);
  });
  it("recusa desconto do item maior que o item, carrinho vazio e sem forma", () => {
    expect(esquemaVenda.safeParse({ ...base, itens: [{ ...base.itens[0], desconto_centavos: 20001 }] }).success).toBe(false);
    expect(esquemaVenda.safeParse({ ...base, itens: [] }).success).toBe(false);
    expect(esquemaVenda.safeParse({ itens: base.itens }).success).toBe(false);
  });
});

describe("esquemaMeta", () => {
  it("converte reais e aceita peças vazias", async () => {
    const { esquemaMeta } = await import("./operacao");
    expect(esquemaMeta.parse({ mes: "2026-12", faturamento_centavos: "25.000,50", pecas: "", observacoes: " " })).toEqual({ mes: "2026-12", faturamento_centavos: 2500050, pecas: null, observacoes: null });
    expect(esquemaMeta.parse({ mes: "2026-01", faturamento_centavos: "100", pecas: "120" }).pecas).toBe(120);
  });

  it("recusa mês inválido, meta zerada e peças negativas", async () => {
    const { esquemaMeta } = await import("./operacao");
    expect(esquemaMeta.safeParse({ mes: "2026-13", faturamento_centavos: "100" }).success).toBe(false);
    expect(esquemaMeta.safeParse({ mes: "2026-12", faturamento_centavos: "0" }).success).toBe(false);
    expect(esquemaMeta.safeParse({ mes: "2026-12", faturamento_centavos: "100", pecas: "-1" }).success).toBe(false);
  });
});
