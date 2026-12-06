// Fase 3 no Postgres embarcado: venda, cancelamento, contagem e entrada de estoque.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal } from "../../scripts/banco-local.mjs";

const DONA = "11111111-1111-1111-1111-111111111111";
let db: PGlite;
const como = <T>(fn: () => Promise<T>): Promise<T> => comoUsuaria(db, DONA, fn);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const saldo = async (vid: string) => (await q<{ s: number }>("select saldo as s from estoque_saldos where variante_id = $1", [vid]))[0]!.s;

let vP: string;
let vM: string;
let forma: string;

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1)", [DONA]);
  await como(async () => {
    await q("select public.salvar_produto($1, $2)", [
      JSON.stringify({ sku: "VES", nome: "Vestido", custo_aquisicao_centavos: 10000, frete_rateado_centavos: 500, preco_praticado_centavos: 29900 }),
      JSON.stringify([{ sku: "VES-P", tamanho: "P" }, { sku: "VES-M", tamanho: "M" }]),
    ]);
    vP = (await q<{ id: string }>("select id from produto_variantes where sku = 'VES-P'"))[0]!.id;
    vM = (await q<{ id: string }>("select id from produto_variantes where sku = 'VES-M'"))[0]!.id;
    forma = (await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual) values ('PIX', 0) returning id"))[0]!.id;
    await q("insert into configuracoes (faturamento_referencia_centavos) values (2000000)");
    await q("insert into despesas (descricao, valor_centavos, periodicidade) values ('Aluguel', 300000, 'mensal')");
  });
}, 60000);
afterAll(async () => db.close());

type ItemTeste = { variante_id: string; quantidade: number; preco_unitario_centavos: number; desconto_centavos?: number };
/** Venda pela função do app (idempotente), pagando tudo na forma de teste. */
const venda = (itens: ItemTeste[], o: { desconto?: number; negativo?: boolean } = {}) => {
  const total = itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos - (i.desconto_centavos ?? 0), 0) - (o.desconto ?? 0);
  const pagamentos = total > 0 ? [{ forma_pagamento_id: forma, valor_centavos: total }] : [{ forma_pagamento_id: forma, valor_centavos: 1 }];
  return q<{ id: string }>("select public.registrar_venda_completa(gen_random_uuid(), $1, $2, null, null, $3, $4) as id", [
    JSON.stringify(itens), JSON.stringify(pagamentos), o.desconto ?? 0, o.negativo ?? false,
  ]);
};

describe("registrar_entrada", () => {
  it("lança várias peças de uma vez", async () => {
    await como(async () => {
      const [r] = await q<{ n: number }>("select public.registrar_entrada($1, 'NF 123') as n", [
        JSON.stringify([
          { variante_id: vP, quantidade: 5, custo_unitario_centavos: 10000 },
          { variante_id: vM, quantidade: 3 },
        ]),
      ]);
      expect(r!.n).toBe(2);
      expect(await saldo(vP)).toBe(5);
      expect(await saldo(vM)).toBe(3);
    });
  });

  it("com atualizar custo, muda o custo do produto e registra no histórico", async () => {
    await como(async () => {
      await q("select public.registrar_entrada($1, null, null, true)", [JSON.stringify([{ variante_id: vP, quantidade: 1, custo_unitario_centavos: 11000 }])]);
      const [p] = await q<{ c: number }>("select custo_aquisicao_centavos::int as c from produtos where sku = 'VES'");
      expect(p!.c).toBe(11000);
      const [h] = await q("select motivo from historico_precos where valor_novo_centavos = 11000");
      expect(h).toEqual({ motivo: "entrada de estoque" });
      expect(await saldo(vP)).toBe(6);
    });
  });

  it("quantidade zero ou negativa é recusada sem gravar nada", async () => {
    await como(async () => {
      await expect(q("select public.registrar_entrada($1)", [JSON.stringify([{ variante_id: vP, quantidade: 2 }, { variante_id: vM, quantidade: 0 }])])).rejects.toThrow(/quantidade inválida/);
      expect(await saldo(vP)).toBe(6);
    });
  });
});

describe("registrar_venda (Fase 3)", () => {
  it("calcula o RF no banco: 3.000 ÷ 20.000 = 0,15", async () => {
    await como(async () => {
      const [ped] = await venda([{ variante_id: vP, quantidade: 2, preco_unitario_centavos: 29900 }]);
      const [p] = await q("select rf_snapshot::float as rf, status from pedidos where id = $1", [ped!.id]);
      expect(p).toEqual({ rf: 0.15, status: "concluido" });
      expect(await saldo(vP)).toBe(4);
    });
  });

  it("duas linhas da mesma variante somam no controle de estoque", async () => {
    await como(async () => {
      await expect(
        venda([
          { variante_id: vM, quantidade: 2, preco_unitario_centavos: 29900 },
          { variante_id: vM, quantidade: 2, preco_unitario_centavos: 29900 },
        ]),
      ).rejects.toThrow(/estoque insuficiente para VES-M \(saldo 1\)/);
      expect(await saldo(vM)).toBe(3); // nada foi gravado
    });
  });

  it("recusa desconto maior que o item ou que o pedido", async () => {
    await como(async () => {
      await expect(venda([{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 1000, desconto_centavos: 1001 }])).rejects.toThrow(/desconto do item/);
      await expect(venda([{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 1000 }], { desconto: 1500 })).rejects.toThrow(/desconto do pedido maior/);
    });
  });

  it("recusa forma de pagamento inativa e variante inativa", async () => {
    await como(async () => {
      await q("update formas_pagamento set ativa = false");
      await expect(venda([{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 1000 }])).rejects.toThrow(/inativa/);
      await q("update formas_pagamento set ativa = true");
      await q("update produto_variantes set ativo = false where id = $1", [vM]);
      await expect(venda([{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 1000 }])).rejects.toThrow(/variante VES-M está inativa/);
      await q("update produto_variantes set ativo = true where id = $1", [vM]);
    });
  });

  it("permite estoque negativo só quando pedido", async () => {
    await como(async () => {
      const [ped] = await venda([{ variante_id: vM, quantidade: 5, preco_unitario_centavos: 1000 }], { negativo: true });
      expect(ped!.id).toBeTruthy();
      expect(await saldo(vM)).toBe(-2);
    });
  });
});

describe("cancelar_pedido", () => {
  it("estorna o estoque uma vez só", async () => {
    await como(async () => {
      const antes = await saldo(vP);
      const [ped] = await venda([{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 29900 }]);
      expect(await saldo(vP)).toBe(antes - 1);
      await q("select public.cancelar_pedido($1, 'cliente desistiu')", [ped!.id]);
      expect(await saldo(vP)).toBe(antes);
      const [p] = await q<{ status: string; observacoes: string }>("select status, observacoes from pedidos where id = $1", [ped!.id]);
      expect(p!.status).toBe("cancelado");
      expect(p!.observacoes).toMatch(/cliente desistiu/);
      await expect(q("select public.cancelar_pedido($1)", [ped!.id])).rejects.toThrow(/já foi cancelado/);
      expect(await saldo(vP)).toBe(antes);
    });
  });
});

describe("ajustar_estoque", () => {
  it("grava só a diferença da contagem", async () => {
    await como(async () => {
      const antes = await saldo(vP);
      const [r] = await q<{ d: number }>("select public.ajustar_estoque($1, $2) as d", [vP, antes + 3]);
      expect(r!.d).toBe(3);
      expect(await saldo(vP)).toBe(antes + 3);
      const [r2] = await q<{ d: number }>("select public.ajustar_estoque($1, $2) as d", [vP, antes + 3]);
      expect(r2!.d).toBe(0);
      await expect(q("select public.ajustar_estoque($1, -1)", [vP])).rejects.toThrow(/zero ou mais/);
    });
  });
});

describe("P0: venda idempotente e cadastro com estoque", () => {
  it("a mesma chave grava um pedido só e baixa o estoque uma vez", async () => {
    await como(async () => {
      await q("select public.ajustar_estoque($1, 5)", [vM]);
      const antes = await saldo(vM);
      const chave = "aaaaaaaa-0000-4000-8000-000000000001";
      const sql = "select public.registrar_venda_completa($1, $2, $3) as id";
      const itens = JSON.stringify([{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 29900 }]);
      const pags = JSON.stringify([{ forma_pagamento_id: forma, valor_centavos: 29900 }]);
      const [a] = await q<{ id: string }>(sql, [chave, itens, pags]);
      const [b] = await q<{ id: string }>(sql, [chave, itens, pags]);
      expect(b!.id).toBe(a!.id);
      expect(await saldo(vM)).toBe(antes - 1);
      expect(await q("select 1 from pedidos where chave_idempotencia = $1", [chave])).toHaveLength(1);
    });
  });

  it("chave nova com estoque insuficiente falha sem deixar pedido", async () => {
    await como(async () => {
      const chave = "aaaaaaaa-0000-4000-8000-000000000002";
      const itens = JSON.stringify([{ variante_id: vM, quantidade: 999, preco_unitario_centavos: 29900 }]);
      const pags = JSON.stringify([{ forma_pagamento_id: forma, valor_centavos: 999 * 29900 }]);
      await expect(q("select public.registrar_venda_completa($1, $2, $3)", [chave, itens, pags])).rejects.toThrow(/estoque insuficiente/);
      expect(await q("select 1 from pedidos where chave_idempotencia = $1", [chave])).toHaveLength(0);
    });
  });

  it("cadastra a peça já com a quantidade de cada tamanho, ao custo da peça", async () => {
    await como(async () => {
      const [r] = await q<{ id: string }>("select public.salvar_produto_com_estoque($1, $2) as id", [
        JSON.stringify({ sku: "BLU", nome: "Blusa", custo_aquisicao_centavos: 4000, frete_rateado_centavos: 300, preco_praticado_centavos: 12900 }),
        JSON.stringify([{ sku: "BLU-P", tamanho: "P", quantidade_inicial: 3 }, { sku: "BLU-M", tamanho: "M", quantidade_inicial: 0 }, { sku: "blu-g", tamanho: "G", quantidade_inicial: "2" }]),
      ]);
      const linhas = await q<{ sku: string; saldo: number }>("select sku, saldo from estoque_saldos where produto_id = $1 order by sku", [r!.id]);
      expect(linhas).toEqual([{ sku: "BLU-M", saldo: 0 }, { sku: "BLU-P", saldo: 3 }, { sku: "blu-g", saldo: 2 }]);
      const custos = await q<{ c: number }>("select distinct custo_unitario_centavos::int as c from movimentacoes_estoque m join produto_variantes v on v.id = m.variante_id where v.produto_id = $1", [r!.id]);
      expect(custos).toEqual([{ c: 4300 }]);
    });
  });

  it("quantidade negativa desfaz o cadastro inteiro", async () => {
    await como(async () => {
      await expect(
        q("select public.salvar_produto_com_estoque($1, $2)", [JSON.stringify({ sku: "NEG", nome: "Neg", preco_praticado_centavos: 1000 }), JSON.stringify([{ sku: "NEG-P", quantidade_inicial: -1 }])]),
      ).rejects.toThrow(/negativa/);
      expect(await q("select 1 from produtos where sku = 'NEG'")).toHaveLength(0);
    });
  });
});
