// Pagamentos de contas (migration 0012) no Postgres embarcado: integral, parcial, estorno, idempotência,
// situação derivada (não gravada à mão), lançamento do mês repetido, RLS e migration rodada de novo.
import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal, PASTA_MIGRATIONS } from "../../scripts/banco-local.mjs";

const DONA = "66666666-6666-6666-6666-666666666666";
const OUTRA = "77777777-7777-7777-7777-777777777777";
let db: PGlite;
const como = <T>(fn: () => Promise<T>, uid = DONA): Promise<T> => comoUsuaria(db, uid, fn);
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const uuid = () => crypto.randomUUID();
const MIGRATION = readFileSync(join(PASTA_MIGRATIONS, "20261208000012_pagamentos_contas.sql"), "utf8");

const novaConta = (descricao: string, valor: number, vencimento = "2026-12-10") =>
  q<{ id: string }>("insert into contas_pagar (descricao, valor_centavos, competencia, vencimento) values ($1, $2, date_trunc('month', $3::date), $3) returning id", [descricao, valor, vencimento]).then((r) => r[0]!.id);
const pagar = (chave: string, conta: string, valor: number, data = "2026-12-01", forma = "pix", obs: string | null = null) =>
  q<{ id: string }>("select public.registrar_pagamento_conta($1, $2, $3, $4, $5, $6) as id", [chave, conta, data, valor, forma, obs]).then((r) => r[0]!.id);
const estornar = (pagamento: string, motivo = "lançado errado") => q<{ id: string }>("select public.estornar_pagamento_conta($1, $2) as id", [pagamento, motivo]).then((r) => r[0]!.id);
const conta = (id: string) => q<{ pago: number; pago_em: string | null; valor: number }>("select pago_centavos::int as pago, pago_em::text, valor_centavos::int as valor from contas_pagar where id = $1", [id]).then((r) => r[0]!);

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1), ($2)", [DONA, OUTRA]);
}, 60000);
afterAll(async () => db.close());

describe("pagamentos de contas", () => {
  it("pagamento parcial mantém o saldo; o segundo quita e grava a data do último", async () => {
    await como(async () => {
      const id = await novaConta("Aluguel", 300000);
      await pagar(uuid(), id, 100000, "2026-12-02");
      expect(await conta(id)).toEqual({ pago: 100000, pago_em: null, valor: 300000 });
      await pagar(uuid(), id, 200000, "2026-12-05", "boleto");
      expect(await conta(id)).toEqual({ pago: 300000, pago_em: "2026-12-05", valor: 300000 });
      await expect(pagar(uuid(), id, 1)).rejects.toThrow(/passa do que falta/);
    });
  });

  it("mesma chave = um pagamento só; mesma chave com outro valor é recusada", async () => {
    await como(async () => {
      const id = await novaConta("Luz", 25000);
      const chave = uuid();
      const a = await pagar(chave, id, 10000);
      const b = await pagar(chave, id, 10000);
      expect(b).toBe(a);
      await expect(pagar(chave, id, 9000)).rejects.toThrow(/outros dados/);
      expect((await conta(id)).pago).toBe(10000);
    });
  });

  it("recusa valor zero, data no futuro e forma desconhecida", async () => {
    await como(async () => {
      const id = await novaConta("Água", 8000);
      await expect(pagar(uuid(), id, 0)).rejects.toThrow(/maior que zero/);
      await expect(pagar(uuid(), id, 100, "2999-01-01")).rejects.toThrow(/futuro/);
      await expect(pagar(uuid(), id, 100, "2026-12-01", "cheque")).rejects.toThrow();
      expect((await conta(id)).pago).toBe(0);
    });
  });

  it("estorno corrige sem apagar: o pagamento original continua e a conta volta a ter saldo", async () => {
    await como(async () => {
      const id = await novaConta("Internet", 15000);
      const p = await pagar(uuid(), id, 15000, "2026-12-03");
      expect((await conta(id)).pago_em).toBe("2026-12-03");
      await estornar(p, "valor era de outra conta");
      expect(await conta(id)).toEqual({ pago: 0, pago_em: null, valor: 15000 });
      await expect(estornar(p)).rejects.toThrow(/já foi estornado/);
      const hist = await q("select tipo, valor_centavos::int as v, observacao from contas_pagamentos where conta_id = $1 order by criado_em, tipo desc", [id]);
      expect(hist).toEqual([
        { tipo: "pagamento", v: 15000, observacao: null },
        { tipo: "estorno", v: 15000, observacao: "valor era de outra conta" },
      ]);
      await expect(estornar(p, "  ")).rejects.toThrow(/motivo/);
      // ajuste = estorno + pagamento certo
      await pagar(uuid(), id, 14000, "2026-12-03");
      expect((await conta(id)).pago).toBe(14000);
    });
  });

  it("situação não é gravada à mão; pagamento não é alterado nem apagado pela API", async () => {
    await como(async () => {
      const id = await novaConta("Contador", 60000);
      await q("update contas_pagar set pago_em = '2026-12-01', pago_centavos = 60000 where id = $1", [id]);
      expect(await conta(id)).toEqual({ pago: 0, pago_em: null, valor: 60000 });
      const p = await pagar(uuid(), id, 20000);
      await expect(q("update contas_pagamentos set valor_centavos = 1 where id = $1", [p])).rejects.toThrow(/diretamente/);
      await expect(q("delete from contas_pagamentos where id = $1", [p])).rejects.toThrow(/diretamente/);
      await expect(q("insert into contas_pagamentos (conta_id, data, valor_centavos) values ($1, '2026-12-01', 40000)", [id])).rejects.toThrow(/diretamente/);
      // valor da conta abaixo do já pago é recusado; conta com pagamento não pode ser apagada
      await expect(q("update contas_pagar set valor_centavos = 10000 where id = $1", [id])).rejects.toThrow(/menor que o já pago/);
      await expect(q("delete from contas_pagar where id = $1", [id])).rejects.toThrow();
      // aumentar o valor de uma conta quitada a deixa parcial
      await pagar(uuid(), id, 40000);
      await q("update contas_pagar set valor_centavos = 70000 where id = $1", [id]);
      expect(await conta(id)).toEqual({ pago: 60000, pago_em: null, valor: 70000 });
    });
  });

  it("outra usuária não vê nem paga as contas da dona", async () => {
    const id = await como(() => novaConta("Seguro", 10000));
    await como(async () => {
      expect(await q("select id from contas_pagamentos")).toEqual([]);
      await expect(pagar(uuid(), id, 100)).rejects.toThrow(/conta não encontrada/);
    }, OUTRA);
    await comoUsuaria(db, null, async () => {
      await expect(q("select id from contas_pagamentos")).rejects.toThrow(/permission denied/);
    });
  });
});

describe("lançar despesas do mês", () => {
  it("repetir o lançamento (até ao mesmo tempo) não duplica e não mexe no que já foi pago", async () => {
    await como(async () => {
      await q("insert into despesas (descricao, valor_centavos, periodicidade, data_referencia, dia_vencimento) values ('Sistema', 9900, 'mensal', '2026-01-01', 15)");
      const [a, b] = await Promise.all([q<{ n: number }>("select public.gerar_contas_do_mes('2027-01-01') as n"), q<{ n: number }>("select public.gerar_contas_do_mes('2027-01-01') as n")]);
      expect(a[0]!.n + b[0]!.n).toBe(1);
      const [c] = await q<{ id: string }>("select id from contas_pagar where descricao = 'Sistema' and competencia = '2027-01-01'");
      await pagar(uuid(), c!.id, 5000);
      expect((await q<{ n: number }>("select public.gerar_contas_do_mes('2027-01-15') as n"))[0]!.n).toBe(0);
      expect((await conta(c!.id)).pago).toBe(5000);
      expect(await q("select id from contas_pagar where descricao = 'Sistema' and competencia = '2027-01-01'")).toHaveLength(1);
    });
  });
});

describe("migration", () => {
  it("conta paga antes da 0012 vira um pagamento; rodar a migration de novo não duplica nada", async () => {
    const id = await como(() => novaConta("Antiga", 12345, "2026-11-10"));
    // simula a conta marcada como paga pela versão anterior (sem o gatilho)
    await db.exec("alter table contas_pagar disable trigger t_deriva_pagamento");
    await db.query("update contas_pagar set pago_em = '2026-11-09' where id = $1", [id]);
    await db.exec("alter table contas_pagar enable trigger t_deriva_pagamento");
    await db.exec(MIGRATION);
    await db.exec(MIGRATION);
    await como(async () => {
      expect(await conta(id)).toEqual({ pago: 12345, pago_em: "2026-11-09", valor: 12345 });
      const pags = await q("select data::text as d, valor_centavos::int as v from contas_pagamentos where conta_id = $1", [id]);
      expect(pags).toEqual([{ d: "2026-11-09", v: 12345 }]);
    });
  });
});
