// Auditoria de segurança (migration 0011) no Postgres embarcado:
// histórico imutável pela API, chave de venda com dados divergentes, preço de tabela, permissões do anônimo.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal } from "../../scripts/banco-local.mjs";

const DONA = "44444444-4444-4444-4444-444444444444";
const OUTRA = "55555555-5555-5555-5555-555555555555";
let db: PGlite;
const como = <T>(fn: () => Promise<T>, uid: string | null = DONA): Promise<T> => comoUsuaria(db, uid, fn);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const saldo = async (vid: string) => (await q<{ s: number }>("select saldo as s from estoque_saldos where variante_id = $1", [vid]))[0]!.s;
const uuid = () => crypto.randomUUID();

let v: string;
let pix: string;
let cliente: string;

const vender = (chave: string, qtd: number, preco: number, extra: { cliente?: string; obs?: string } = {}) =>
  q<{ id: string }>("select public.registrar_venda_completa($1, $2, $3, null, $4, 0, false, $5) as id", [
    chave,
    JSON.stringify([{ variante_id: v, quantidade: qtd, preco_unitario_centavos: preco }]),
    JSON.stringify([{ forma_pagamento_id: pix, valor_centavos: qtd * preco }]),
    extra.cliente ?? null,
    extra.obs ?? null,
  ]).then((r) => r[0]!.id);

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1), ($2)", [DONA, OUTRA]);
  await como(async () => {
    await q("select public.salvar_produto_com_estoque($1, $2)", [
      JSON.stringify({ sku: "SAI", nome: "Saia", custo_aquisicao_centavos: 5000, preco_praticado_centavos: 15000 }),
      JSON.stringify([{ sku: "SAI-P", tamanho: "P", quantidade_inicial: 3 }]),
    ]);
    v = (await q<{ id: string }>("select id from produto_variantes where sku = 'SAI-P'"))[0]!.id;
    pix = (await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual) values ('PIX', 0) returning id"))[0]!.id;
    cliente = (await q<{ id: string }>("insert into clientes (nome) values ('Ana') returning id"))[0]!.id;
  });
}, 60000);
afterAll(async () => db.close());

describe("histórico só muda pelas funções do sistema", () => {
  it("API direta não apaga pedido, não muda preço/custo de item e não lança estoque", async () => {
    await como(async () => {
      const id = await vender(uuid(), 1, 15000);
      await expect(q("delete from pedidos where id = $1", [id])).rejects.toThrow(/não pode ser alterado diretamente/);
      await expect(q("update pedido_itens set preco_unitario_centavos = 1 where pedido_id = $1", [id])).rejects.toThrow(/diretamente/);
      await expect(q("update pedido_itens set custo_unitario_snapshot_centavos = 0 where pedido_id = $1", [id])).rejects.toThrow(/diretamente/);
      await expect(q("update pedidos set taxa_pagamento_snapshot = 0.5 where id = $1", [id])).rejects.toThrow(/diretamente/);
      await expect(q("update pedido_pagamentos set valor_centavos = 1 where pedido_id = $1", [id])).rejects.toThrow(/diretamente/);
      await expect(q("insert into movimentacoes_estoque (variante_id, tipo, quantidade) values ($1, 'entrada', 50)", [v])).rejects.toThrow(/diretamente/);
      await expect(q("delete from movimentacoes_estoque where pedido_id = $1", [id])).rejects.toThrow(/diretamente/);
      await expect(q("insert into pedidos (desconto_pedido_centavos) values (0)")).rejects.toThrow(/diretamente/);
      // nada mudou
      const [it] = await q<{ p: number }>("select preco_unitario_centavos::int as p from pedido_itens where pedido_id = $1", [id]);
      expect(it!.p).toBe(15000);
    });
  });

  it("a liberação não sobra depois da função: escrita direta seguinte continua bloqueada", async () => {
    await como(async () => {
      await q("select public.ajustar_estoque($1, 10)", [v]);
      await expect(q("insert into movimentacoes_estoque (variante_id, tipo, quantidade) values ($1, 'entrada', 1)", [v])).rejects.toThrow(/diretamente/);
      expect(await saldo(v)).toBe(10);
    });
  });

  it("apagar a cliente só desvincula as vendas dela (on delete set null continua funcionando)", async () => {
    await como(async () => {
      const id = await vender(uuid(), 1, 15000, { cliente });
      await q("delete from clientes where id = $1", [cliente]);
      const [p] = await q("select cliente_id from pedidos where id = $1", [id]);
      expect(p).toEqual({ cliente_id: null });
    });
  });

  it("cancelar e devolver continuam funcionando", async () => {
    await como(async () => {
      const antes = await saldo(v);
      const a = await vender(uuid(), 1, 15000);
      await q("select public.cancelar_pedido($1, 'teste')", [a]);
      expect(await saldo(v)).toBe(antes);
      const b = await vender(uuid(), 1, 15000);
      const [item] = await q<{ id: string }>("select id from pedido_itens where pedido_id = $1", [b]);
      await q("select public.registrar_devolucao($1, $2, $3, 'devolucao', 'reembolso', $4)", [uuid(), b, JSON.stringify([{ pedido_item_id: item!.id, quantidade: 1 }]), pix]);
      expect(await saldo(v)).toBe(antes);
    });
  });
});

describe("chave da venda", () => {
  it("reenvio idêntico devolve o mesmo pedido; mesma chave com outros dados é recusada", async () => {
    await como(async () => {
      const chave = uuid();
      const antes = await saldo(v);
      const a = await vender(chave, 1, 15000);
      expect(await vender(chave, 1, 15000)).toBe(a);
      await expect(vender(chave, 2, 15000)).rejects.toThrow(/já foi registrada como pedido nº \d+ com outros itens/);
      await expect(vender(chave, 1, 9900)).rejects.toThrow(/já foi registrada/);
      await expect(vender(chave, 1, 15000, { obs: "outra" })).rejects.toThrow(/já foi registrada/);
      expect(await saldo(v)).toBe(antes - 1);
      expect(await q("select 1 from pedidos where chave_idempotencia = $1", [chave])).toHaveLength(1);
    });
  });

  it("devolução: mesma chave com outra quantidade é recusada", async () => {
    await como(async () => {
      const ped = await vender(uuid(), 2, 15000);
      const [item] = await q<{ id: string }>("select id from pedido_itens where pedido_id = $1", [ped]);
      const chave = uuid();
      const sql = "select public.registrar_devolucao($1, $2, $3, 'troca', 'vale') as id";
      const [a] = await q<{ id: string }>(sql, [chave, ped, JSON.stringify([{ pedido_item_id: item!.id, quantidade: 1 }])]);
      const [b] = await q<{ id: string }>(sql, [chave, ped, JSON.stringify([{ pedido_item_id: item!.id, quantidade: 1 }])]);
      expect(b!.id).toBe(a!.id);
      await expect(q(sql, [chave, ped, JSON.stringify([{ pedido_item_id: item!.id, quantidade: 2 }])])).rejects.toThrow(/já foi registrada/);
    });
  });

  it("guarda o preço de tabela do momento: preço alterado no PDV fica visível", async () => {
    await como(async () => {
      const id = await vender(uuid(), 1, 9900);
      const [it] = await q("select preco_unitario_centavos::int as vendido, preco_tabela_snapshot_centavos::int as tabela from pedido_itens where pedido_id = $1", [id]);
      expect(it).toEqual({ vendido: 9900, tabela: 15000 });
      // mudar o preço da peça depois não mexe na venda antiga
      await q("update produtos set preco_praticado_centavos = 20000 where sku = 'SAI'");
      const [depois] = await q("select preco_tabela_snapshot_centavos::int as tabela from pedido_itens where pedido_id = $1", [id]);
      expect(depois).toEqual({ tabela: 15000 });
    });
  });
});

describe("permissões", () => {
  it("anônimo não executa nenhuma função do sistema nem lê tabelas", async () => {
    const funcoes = await q<{ f: string }>(
      `select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    expect(funcoes.map((r) => r.f)).toEqual([]);
    await como(async () => {
      await expect(q("select * from pedidos")).rejects.toThrow(/permission denied/);
      await expect(q("select * from estoque_saldos")).rejects.toThrow(/permission denied/);
    }, null);
  });

  it("funções antigas de venda sem chave não estão disponíveis para a usuária", async () => {
    await como(async () => {
      await expect(q("select public.registrar_venda($1, $2)", ["[]", pix])).rejects.toThrow(/permission denied/);
    });
  });

  it("outra usuária não vê nem altera nada da dona", async () => {
    await como(async () => {
      expect(await q("select 1 from pedidos")).toHaveLength(0);
      expect(await q("select 1 from auditoria")).toHaveLength(0);
      await expect(q("select public.ajustar_estoque($1, 0)", [v])).rejects.toThrow(/variante não encontrada/);
    }, OUTRA);
  });

  it("mudança de configuração (taxas) fica na auditoria", async () => {
    await como(async () => {
      await q("insert into configuracoes (aliquota_imposto_venda) values (0.06) on conflict (owner_id) do update set aliquota_imposto_venda = 0.06");
      await q("update configuracoes set aliquota_imposto_venda = 0.08");
      const linhas = await q<{ acao: string }>("select acao from auditoria where tabela = 'configuracoes' order by id");
      expect(linhas.map((l) => l.acao)).toContain("update");
    });
  });
});

describe("venda de valor zero", () => {
  it("brinde com desconto total grava sem pagamento; venda com valor exige pagamento", async () => {
    await como(async () => {
      await q("select public.ajustar_estoque($1, 5)", [v]);
      const itens = JSON.stringify([{ variante_id: v, quantidade: 1, preco_unitario_centavos: 15000, desconto_centavos: 15000 }]);
      const [r] = await q<{ id: string }>("select public.registrar_venda_completa($1, $2, '[]') as id", [uuid(), itens]);
      expect(r!.id).toBeTruthy();
      const cheio = JSON.stringify([{ variante_id: v, quantidade: 1, preco_unitario_centavos: 15000 }]);
      await expect(q("select public.registrar_venda_completa($1, $2, '[]')", [uuid(), cheio])).rejects.toThrow(/informe como a cliente pagou/);
    });
  });
});

describe("conferir_integridade", () => {
  it("aponta preço alterado no PDV, venda abaixo do custo e estoque negativo", async () => {
    await como(async () => {
      const antes = Object.fromEntries((await q<{ codigo: string; quantidade: number }>("select codigo, quantidade from conferir_integridade()")).map((r) => [r.codigo, r.quantidade]));
      // vendida a 40,00 (tabela 200,00, custo 50,00) e com estoque negativo permitido
      const s = await saldo(v);
      await q("select public.registrar_venda_completa($1, $2, $3, null, null, 0, true)", [
        uuid(),
        JSON.stringify([{ variante_id: v, quantidade: s + 1, preco_unitario_centavos: 4000 }]),
        JSON.stringify([{ forma_pagamento_id: pix, valor_centavos: (s + 1) * 4000 }]),
      ]);
      const depois = Object.fromEntries((await q<{ codigo: string; quantidade: number }>("select codigo, quantidade from conferir_integridade()")).map((r) => [r.codigo, r.quantidade]));
      expect(depois.preco_alterado).toBe(antes.preco_alterado! + 1);
      expect(depois.abaixo_do_custo).toBe(antes.abaixo_do_custo! + 1);
      expect(depois.estoque_negativo).toBe(1);
      expect(depois.pagamento_divergente).toBe(0);
    });
  });
});
