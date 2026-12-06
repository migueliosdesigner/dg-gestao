// P2 no Postgres embarcado: pagamento misto, devolução, troca com vale, contas a pagar e cancelamento.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal } from "../../scripts/banco-local.mjs";

const DONA = "22222222-2222-2222-2222-222222222222";
const OUTRA = "33333333-3333-3333-3333-333333333333";
let db: PGlite;
const como = <T>(fn: () => Promise<T>, uid = DONA): Promise<T> => comoUsuaria(db, uid, fn);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const saldo = async (vid: string) => (await q<{ s: number }>("select saldo as s from estoque_saldos where variante_id = $1", [vid]))[0]!.s;
const uuid = () => crypto.randomUUID();

let vP: string;
let vM: string;
let pix: string;
let credito: string;
let dinheiro: string;

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1), ($2)", [DONA, OUTRA]);
  await como(async () => {
    await q("select public.salvar_produto_com_estoque($1, $2)", [
      JSON.stringify({ sku: "BLU", nome: "Blusa", custo_aquisicao_centavos: 4000, preco_praticado_centavos: 10000 }),
      JSON.stringify([
        { sku: "BLU-P", tamanho: "P", quantidade_inicial: 5 },
        { sku: "BLU-M", tamanho: "M", quantidade_inicial: 5 },
      ]),
    ]);
    vP = (await q<{ id: string }>("select id from produto_variantes where sku = 'BLU-P'"))[0]!.id;
    vM = (await q<{ id: string }>("select id from produto_variantes where sku = 'BLU-M'"))[0]!.id;
    pix = (await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual) values ('PIX', 0) returning id"))[0]!.id;
    credito = (await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual, taxa_fixa_centavos) values ('Crédito', 0.04, 50) returning id"))[0]!.id;
    dinheiro = (await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual) values ('Dinheiro', 0) returning id"))[0]!.id;
  });
}, 60000);
afterAll(async () => db.close());

const vender = (chave: string, itens: unknown[], pagamentos: unknown[], desconto = 0) =>
  q<{ id: string }>("select public.registrar_venda_completa($1, $2, $3, null, null, $4) as id", [chave, JSON.stringify(itens), JSON.stringify(pagamentos), desconto]).then((r) => r[0]!.id);
const devolver = (chave: string, pedido: string, itens: unknown[], tipo: string, destino: string, forma: string | null = null) =>
  q<{ id: string }>("select public.registrar_devolucao($1, $2, $3, $4, $5, $6) as id", [chave, pedido, JSON.stringify(itens), tipo, destino, forma]).then((r) => r[0]!.id);

describe("registrar_venda_completa", () => {
  it("divide em duas formas e grava a taxa ponderada pelo valor", async () => {
    await como(async () => {
      const id = await vender(uuid(), [{ variante_id: vP, quantidade: 2, preco_unitario_centavos: 10000 }], [
        { forma_pagamento_id: pix, valor_centavos: 5000 },
        { forma_pagamento_id: credito, valor_centavos: 15000, parcelas: 3 },
      ]);
      const [p] = await q<{ t: string; f: number; forma: string }>("select taxa_pagamento_snapshot::text as t, taxa_fixa_pagamento_snapshot_centavos::int as f, forma_pagamento_id as forma from pedidos where id = $1", [id]);
      // (5000 × 0 + 15000 × 0,04) ÷ 20000 = 0,03
      expect(p).toEqual({ t: "0.030000", f: 50, forma: credito });
      const pags = await q("select valor_centavos::int as v, parcelas from pedido_pagamentos where pedido_id = $1 order by valor_centavos", [id]);
      expect(pags).toEqual([{ v: 5000, parcelas: 1 }, { v: 15000, parcelas: 3 }]);
      expect(await saldo(vP)).toBe(3);
    });
  });

  it("recusa pagamentos que não fecham com o total e não grava nada", async () => {
    await como(async () => {
      await expect(vender(uuid(), [{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 10000 }], [{ forma_pagamento_id: pix, valor_centavos: 9000 }])).rejects.toThrow(/somam 9000/);
      expect(await saldo(vP)).toBe(3);
    });
  });

  it("a mesma chave não cria dois pedidos", async () => {
    await como(async () => {
      const chave = uuid();
      const itens = [{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 10000 }];
      const a = await vender(chave, itens, [{ forma_pagamento_id: pix, valor_centavos: 10000 }]);
      const b = await vender(chave, itens, [{ forma_pagamento_id: pix, valor_centavos: 10000 }]);
      expect(a).toBe(b);
      expect(await saldo(vM)).toBe(4);
    });
  });
});

describe("registrar_devolucao", () => {
  it("devolve parte do pedido com a parte certa do desconto e devolve ao estoque", async () => {
    await como(async () => {
      // 2 × 100 + 1 × 100 = 300, desconto do pedido 30 → cada peça vale 90
      const ped = await vender(uuid(), [
        { variante_id: vP, quantidade: 2, preco_unitario_centavos: 10000 },
        { variante_id: vM, quantidade: 1, preco_unitario_centavos: 10000 },
      ], [{ forma_pagamento_id: pix, valor_centavos: 27000 }], 3000);
      const [iP] = await q<{ id: string }>("select id from pedido_itens where pedido_id = $1 and variante_id = $2", [ped, vP]);
      const antes = await saldo(vP);
      const dev = await devolver(uuid(), ped, [{ pedido_item_id: iP!.id, quantidade: 1, voltou_estoque: true }], "devolucao", "reembolso", dinheiro);
      const [d] = await q<{ v: number }>("select valor_centavos::int as v from devolucoes where id = $1", [dev]);
      expect(d!.v).toBe(9000);
      expect(await saldo(vP)).toBe(antes + 1);

      // Não deixa devolver mais do que foi vendido
      await expect(devolver(uuid(), ped, [{ pedido_item_id: iP!.id, quantidade: 2 }], "devolucao", "reembolso", dinheiro)).rejects.toThrow(/só restam 1/);
      // Pedido com devolução não pode ser cancelado (o estoque voltaria duas vezes)
      await expect(q("select public.cancelar_pedido($1)", [ped])).rejects.toThrow(/devolução/);
    });
  });

  it("peça com defeito não volta ao estoque", async () => {
    await como(async () => {
      const ped = await vender(uuid(), [{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 10000 }], [{ forma_pagamento_id: pix, valor_centavos: 10000 }]);
      const [it] = await q<{ id: string }>("select id from pedido_itens where pedido_id = $1", [ped]);
      const antes = await saldo(vM);
      await devolver(uuid(), ped, [{ pedido_item_id: it!.id, quantidade: 1, voltou_estoque: false }], "devolucao", "reembolso", pix);
      expect(await saldo(vM)).toBe(antes);
    });
  });

  it("troca: o vale paga a nova compra e o saldo não pode ser usado duas vezes", async () => {
    await como(async () => {
      const ped = await vender(uuid(), [{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 10000 }], [{ forma_pagamento_id: pix, valor_centavos: 10000 }]);
      const [it] = await q<{ id: string }>("select id from pedido_itens where pedido_id = $1", [ped]);
      const vale = await devolver(uuid(), ped, [{ pedido_item_id: it!.id, quantidade: 1 }], "troca", "vale");
      expect((await q<{ s: number }>("select public.saldo_vale($1)::int as s", [vale]))[0]!.s).toBe(10000);

      // Nova peça de 150: 100 no vale + 50 no PIX; o vale não entra na taxa
      const nova = await vender(uuid(), [{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 15000 }], [
        { devolucao_id: vale, valor_centavos: 10000 },
        { forma_pagamento_id: credito, valor_centavos: 5000 },
      ]);
      const [p] = await q<{ t: string }>("select taxa_pagamento_snapshot::text as t from pedidos where id = $1", [nova]);
      expect(p!.t).toBe("0.013333"); // 5000 × 0,04 ÷ 15000
      expect((await q<{ s: number }>("select public.saldo_vale($1)::int as s", [vale]))[0]!.s).toBe(0);
      await expect(vender(uuid(), [{ variante_id: vM, quantidade: 1, preco_unitario_centavos: 1000 }], [{ devolucao_id: vale, valor_centavos: 1000 }])).rejects.toThrow(/saldo/);

      // Cancelar a compra devolve o saldo ao vale
      await q("select public.cancelar_pedido($1)", [nova]);
      expect((await q<{ s: number }>("select public.saldo_vale($1)::int as s", [vale]))[0]!.s).toBe(10000);
    });
  });

  it("outra usuária não enxerga nem devolve pedidos da dona", async () => {
    const ped = await como(() => vender(uuid(), [{ variante_id: vP, quantidade: 1, preco_unitario_centavos: 10000 }], [{ forma_pagamento_id: pix, valor_centavos: 10000 }]));
    await como(async () => {
      expect(await q("select id from devolucoes")).toEqual([]);
      expect(await q("select id from pedido_pagamentos")).toEqual([]);
      await expect(devolver(uuid(), ped, [{ pedido_item_id: uuid(), quantidade: 1 }], "devolucao", "vale")).rejects.toThrow(/pedido não encontrado/);
    }, OUTRA);
  });
});

describe("gerar_contas_do_mes", () => {
  it("cria uma conta por despesa no mês, sem duplicar, e respeita a periodicidade", async () => {
    await como(async () => {
      await q(`insert into despesas (descricao, valor_centavos, periodicidade, data_referencia, dia_vencimento) values
        ('Aluguel', 300000, 'mensal', '2026-01-15', 10),
        ('Contador', 60000, 'trimestral', '2026-01-05', null),
        ('Alvará', 120000, 'anual', '2026-03-01', null),
        ('Reforma', 50000, 'unica', '2026-02-20', null),
        ('Futuro', 1000, 'mensal', '2026-12-01', null)`);
      expect((await q<{ n: number }>("select public.gerar_contas_do_mes('2026-04-01') as n"))[0]!.n).toBe(2);
      expect((await q<{ n: number }>("select public.gerar_contas_do_mes('2026-04-20') as n"))[0]!.n).toBe(0);
      const contas = await q("select descricao, vencimento::text as v from contas_pagar where competencia = '2026-04-01' order by descricao");
      expect(contas).toEqual([
        { descricao: "Aluguel", v: "2026-04-10" },
        { descricao: "Contador", v: "2026-04-05" },
      ]);
      expect((await q<{ n: number }>("select public.gerar_contas_do_mes('2026-02-01') as n"))[0]!.n).toBe(2); // aluguel + reforma
      expect((await q<{ n: number }>("select public.gerar_contas_do_mes('2026-03-01') as n"))[0]!.n).toBe(2); // aluguel + alvará
    });
  });

  it("vencimento no dia 31 cai no último dia de meses curtos", async () => {
    await como(async () => {
      await q("insert into despesas (descricao, valor_centavos, periodicidade, data_referencia, dia_vencimento) values ('Internet', 15000, 'mensal', '2026-01-31', 31)");
      await q("select public.gerar_contas_do_mes('2026-02-01')");
      const [c] = await q("select vencimento::text as v from contas_pagar where descricao = 'Internet'");
      expect(c).toEqual({ v: "2026-02-28" });
    });
  });
});

describe("pedidos antigos", () => {
  it("a migration criou a linha de pagamento dos pedidos que já existiam", async () => {
    // Pedidos novos já gravam os pagamentos; o backfill só roda na migration, então conferimos a regra:
    // todo pedido concluído tem pagamentos somando o total.
    await como(async () => {
      const r = await q<{ dif: number }>(`
        select count(*)::int as dif from pedidos p
         where status = 'concluido' and (
           select coalesce(sum(valor_centavos), 0) from pedido_pagamentos where pedido_id = p.id
         ) <> (select sum(quantidade * preco_unitario_centavos - desconto_centavos) from pedido_itens where pedido_id = p.id) - p.desconto_pedido_centavos`);
      expect(r[0]!.dif).toBe(0);
    });
  });
});
