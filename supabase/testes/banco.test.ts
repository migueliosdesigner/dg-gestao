// Testes do banco (migrations reais) num Postgres embarcado, simulando o Supabase:
// RLS por dona, funções atômicas da Fase 2 e histórico automático de preços.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal } from "../../scripts/banco-local.mjs";

const DONA = "11111111-1111-1111-1111-111111111111";
const OUTRA = "22222222-2222-2222-2222-222222222222";

let db: PGlite;
const como = <T>(uid: string | null, fn: () => Promise<T>): Promise<T> => comoUsuaria(db, uid, fn);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

const produtoBase = {
  sku: "CAM-01",
  nome: "Camiseta",
  custo_aquisicao_centavos: 2500,
  frete_rateado_centavos: 200,
  embalagem_centavos: 150,
  preco_praticado_centavos: 4990,
};

async function criarProduto(produto: Record<string, unknown> = produtoBase, variantes: unknown[] = [{ sku: "CAM-01-P", tamanho: "P" }]) {
  const [r] = await q<{ id: string }>("select public.salvar_produto($1, $2) as id", [JSON.stringify(produto), JSON.stringify(variantes)]);
  return r!.id;
}

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1), ($2)", [DONA, OUTRA]);
}, 60000);

afterAll(async () => {
  await db.close();
});

describe("salvar_produto", () => {
  it("cria produto e variantes numa transação", async () => {
    await como(DONA, async () => {
      const id = await criarProduto();
      const vars = await q("select sku, tamanho from produto_variantes where produto_id = $1", [id]);
      expect(vars).toEqual([{ sku: "CAM-01-P", tamanho: "P" }]);
    });
  });

  it("recusa produto sem variante e não grava nada", async () => {
    await como(DONA, async () => {
      await expect(criarProduto({ ...produtoBase, sku: "SEM-VAR" }, [])).rejects.toThrow(/pelo menos um tamanho/);
      expect(await q("select 1 from produtos where sku = 'SEM-VAR'")).toHaveLength(0);
    });
  });

  it("SKU repetido falha sem deixar produto pela metade", async () => {
    await como(DONA, async () => {
      await expect(criarProduto({ ...produtoBase, nome: "Outra" }, [{ sku: "OUTRA-P" }])).rejects.toThrow();
      expect(await q("select 1 from produto_variantes where sku = 'OUTRA-P'")).toHaveLength(0);
    });
  });

  it("variante removida: apaga se nunca teve movimento, desativa se teve", async () => {
    await como(DONA, async () => {
      const id = await criarProduto({ ...produtoBase, sku: "VES-01" }, [
        { sku: "VES-01-P", tamanho: "P" },
        { sku: "VES-01-M", tamanho: "M" },
        { sku: "VES-01-G", tamanho: "G" },
      ]);
      const vars = await q<{ id: string; sku: string }>("select id, sku from produto_variantes where produto_id = $1 order by sku", [id]);
      const porSku = Object.fromEntries(vars.map((v) => [v.sku, v.id]));
      await q("select public.registrar_entrada($1)", [JSON.stringify([{ variante_id: porSku["VES-01-M"], quantidade: 3 }])]);

      // mantém só a P
      await q("select public.salvar_produto($1, $2)", [
        JSON.stringify({ ...produtoBase, id, sku: "VES-01" }),
        JSON.stringify([{ id: porSku["VES-01-P"], sku: "VES-01-P", tamanho: "P" }]),
      ]);
      const depois = await q("select sku, ativo from produto_variantes where produto_id = $1 order by sku", [id]);
      expect(depois).toEqual([
        { sku: "VES-01-M", ativo: false }, // teve entrada de estoque: só desativa
        { sku: "VES-01-P", ativo: true },
      ]);
    });
  });
});

describe("RLS", () => {
  it("outra usuária não vê nem altera os produtos da dona", async () => {
    await como(OUTRA, async () => {
      expect(await q("select * from produtos")).toHaveLength(0);
      expect(await q("select * from historico_precos")).toHaveLength(0);
      const alterados = await q("update produtos set preco_praticado_centavos = 1 returning id");
      expect(alterados).toHaveLength(0);
    });
  });

  it("anônimo não executa as funções novas", async () => {
    await como(null, async () => {
      await expect(q("select public.salvar_produto('{}'::jsonb, '[]'::jsonb)")).rejects.toThrow(/permission denied/);
      await expect(q("select public.importar_planilha('{}'::jsonb)")).rejects.toThrow(/permission denied/);
    });
  });
});

describe("histórico de preços", () => {
  it("cadastro e edição ficam registrados com valor anterior e novo", async () => {
    await como(DONA, async () => {
      const [p] = await q<{ id: string }>("select id from produtos where sku = 'CAM-01'");
      await q("update produtos set preco_praticado_centavos = 5490 where id = $1", [p!.id]);
      const hist = await q(
        "select campo, valor_anterior_centavos::int as antes, valor_novo_centavos::int as novo, motivo from historico_precos where produto_id = $1 and campo = 'preco_praticado' order by criado_em, valor_novo_centavos",
        [p!.id],
      );
      expect(hist).toEqual([
        { campo: "preco_praticado", antes: null, novo: 4990, motivo: "cadastro" },
        { campo: "preco_praticado", antes: 4990, novo: 5490, motivo: "edição" },
      ]);
    });
  });

  it("histórico não pode ser editado nem apagado", async () => {
    await como(DONA, async () => {
      expect(await q("update historico_precos set motivo = 'x' returning id")).toHaveLength(0);
      expect(await q("delete from historico_precos returning id")).toHaveLength(0);
    });
  });
});

describe("aplicar_reajuste", () => {
  it("aplica os preços aprovados, marca o relatório e registra o motivo", async () => {
    await como(DONA, async () => {
      const [p] = await q<{ id: string }>("select id from produtos where sku = 'CAM-01'");
      const [ev] = await q<{ id: string }>("insert into eventos_recalculo (origem, descricao) values ('configuracao', 'Imposto 6% → 8%') returning id");
      const [r] = await q<{ n: number }>("select public.aplicar_reajuste($1, $2) as n", [
        ev!.id,
        JSON.stringify([{ produto_id: p!.id, preco_novo_centavos: 5590, preco_esperado_centavos: 5490 }]),
      ]);
      expect(r!.n).toBe(1);
      const [prod] = await q<{ preco: number }>("select preco_praticado_centavos::int as preco from produtos where id = $1", [p!.id]);
      expect(prod!.preco).toBe(5590);
      const [h] = await q("select motivo, evento_recalculo_id from historico_precos where valor_novo_centavos = 5590");
      expect(h).toEqual({ motivo: "reajuste aprovado", evento_recalculo_id: ev!.id });
      const [e] = await q<{ aprovados: string[]; revisado: boolean }>("select aprovados, revisado_em is not null as revisado from eventos_recalculo where id = $1", [ev!.id]);
      expect(e!.aprovados).toEqual([p!.id]);
      expect(e!.revisado).toBe(true); // sai da lista de pendentes
    });
  });

  it("se um preço mudou depois do relatório, nada é aplicado", async () => {
    await como(DONA, async () => {
      const [p] = await q<{ id: string }>("select id from produtos where sku = 'CAM-01'");
      const [v] = await q<{ id: string }>("select id from produtos where sku = 'VES-01'");
      const [ev] = await q<{ id: string }>("insert into eventos_recalculo (origem, descricao) values ('produto', 'lote') returning id");
      await expect(
        q("select public.aplicar_reajuste($1, $2)", [
          ev!.id,
          JSON.stringify([
            { produto_id: v!.id, preco_novo_centavos: 9990, preco_esperado_centavos: 4990 },
            { produto_id: p!.id, preco_novo_centavos: 1, preco_esperado_centavos: 4990 }, // está 5590
          ]),
        ]),
      ).rejects.toThrow(/mudou depois do relatório/);
      const [vest] = await q<{ preco: number }>("select preco_praticado_centavos::int as preco from produtos where id = $1", [v!.id]);
      expect(vest!.preco).toBe(4990); // a primeira linha também foi desfeita
    });
  });
});

describe("importar_planilha", () => {
  const dados = (modo: string, preco: number) =>
    JSON.stringify({
      modo_conflito: modo,
      produtos: [
        { sku: "P001", nome: "Camiseta Premium", categoria: "Mercadoria", fornecedor: "Fornecedor Exemplo", custo_aquisicao_centavos: 2500, frete_rateado_centavos: 200, outros_custos_centavos: 150, margem_desejada: 0.3, preco_praticado_centavos: preco },
        { sku: "P002", nome: "Caneca", categoria: "mercadoria", fornecedor: "fornecedor exemplo", custo_aquisicao_centavos: 1200, preco_praticado_centavos: 2990 },
      ],
    });

  it("cria categorias, fornecedores, produtos e uma variante por produto", async () => {
    await como(DONA, async () => {
      const [r] = await q<{ r: Record<string, number> }>("select public.importar_planilha($1) as r", [dados("pular", 4990)]);
      expect(r!.r).toEqual({ produtos_criados: 2, produtos_atualizados: 0, produtos_pulados: 0, fornecedores_criados: 1, categorias_criadas: 1 });
      expect(await q("select sku from produto_variantes where sku in ('P001','P002') order by sku")).toEqual([{ sku: "P001" }, { sku: "P002" }]);
      const [h] = await q("select motivo from historico_precos h join produtos p on p.id = h.produto_id where p.sku = 'P001' and campo = 'preco_praticado'");
      expect(h).toEqual({ motivo: "importação" });
    });
  });

  it("de novo com 'pular' não mexe; com 'atualizar' atualiza o preço", async () => {
    await como(DONA, async () => {
      const [a] = await q<{ r: Record<string, number> }>("select public.importar_planilha($1) as r", [dados("pular", 5990)]);
      expect(a!.r.produtos_pulados).toBe(2);
      const [b] = await q<{ r: Record<string, number> }>("select public.importar_planilha($1) as r", [dados("atualizar", 5990)]);
      expect(b!.r.produtos_atualizados).toBe(2);
      const [p] = await q<{ preco: number }>("select preco_praticado_centavos::int as preco from produtos where sku = 'P001'");
      expect(p!.preco).toBe(5990);
    });
  });
});

describe("registrar_venda com valor por peça", () => {
  it("grava o valor digitado por peça e RF zero", async () => {
    await como(DONA, async () => {
      await q("insert into configuracoes (metodo_rateio, valor_fixo_por_peca_centavos, pecas_previstas_mes) values ('valor_por_peca', 1200, 200)");
      await q("insert into despesas (descricao, valor_centavos, periodicidade) values ('Aluguel', 300000, 'mensal')");
      const [fp] = await q<{ id: string }>("insert into formas_pagamento (nome, taxa_percentual, taxa_fixa_centavos) values ('Crédito', 0.035, 40) returning id");
      const [v] = await q<{ id: string }>("select id from produto_variantes where sku = 'CAM-01-P'");
      await q("select public.registrar_entrada($1)", [JSON.stringify([{ variante_id: v!.id, quantidade: 5 }])]);

      const [ped] = await q<{ id: string }>("select public.registrar_venda_completa(gen_random_uuid(), $1, $2) as id", [
        JSON.stringify([{ variante_id: v!.id, quantidade: 1, preco_unitario_centavos: 5590 }]),
        JSON.stringify([{ forma_pagamento_id: fp!.id, valor_centavos: 5590 }]),
      ]);
      const [item] = await q("select fixo_por_peca_snapshot_centavos::int as fixo, custo_unitario_snapshot_centavos::int as custo from pedido_itens where pedido_id = $1", [ped!.id]);
      expect(item).toEqual({ fixo: 1200, custo: 2850 }); // o fixo fica fora do CMV
      const [pedido] = await q("select rf_snapshot::float as rf, taxa_fixa_pagamento_snapshot_centavos::int as taxa_fixa from pedidos where id = $1", [ped!.id]);
      expect(pedido).toEqual({ rf: 0, taxa_fixa: 40 });
    });
  });

  it("sem valor digitado, calcula despesas fixas ÷ peças previstas (3.000 / 200 = 15,00)", async () => {
    await como(DONA, async () => {
      await q("update configuracoes set valor_fixo_por_peca_centavos = null");
      const [fp] = await q<{ id: string }>("select id from formas_pagamento limit 1");
      const [v] = await q<{ id: string }>("select id from produto_variantes where sku = 'CAM-01-P'");
      const [ped] = await q<{ id: string }>("select public.registrar_venda_completa(gen_random_uuid(), $1, $2) as id", [
        JSON.stringify([{ variante_id: v!.id, quantidade: 1, preco_unitario_centavos: 5590 }]),
        JSON.stringify([{ forma_pagamento_id: fp!.id, valor_centavos: 5590 }]),
      ]);
      const [item] = await q("select fixo_por_peca_snapshot_centavos::int as fixo from pedido_itens where pedido_id = $1", [ped!.id]);
      expect(item).toEqual({ fixo: 1500 });
    });
  });
});
