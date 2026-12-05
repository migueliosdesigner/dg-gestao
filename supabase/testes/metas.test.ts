// Fase 4 no Postgres embarcado: metas do mês com RLS.
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comoUsuaria, criarBancoLocal } from "../../scripts/banco-local.mjs";

const DONA = "11111111-1111-1111-1111-111111111111";
const OUTRA = "22222222-2222-2222-2222-222222222222";
let db: PGlite;
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

beforeAll(async () => {
  db = await criarBancoLocal();
  await db.query("insert into auth.users (id) values ($1), ($2)", [DONA, OUTRA]);
}, 60000);
afterAll(async () => db.close());

describe("metas", () => {
  it("uma meta por mês, sempre no dia 1, valores não negativos", async () => {
    await comoUsuaria(db, DONA, async () => {
      await q("insert into metas (mes, faturamento_centavos, pecas) values ('2026-12-01', 3000000, 120)");
      await expect(q("insert into metas (mes, faturamento_centavos) values ('2026-12-01', 1)")).rejects.toThrow(/duplicate|unique/);
      await expect(q("insert into metas (mes, faturamento_centavos) values ('2026-11-15', 1)")).rejects.toThrow(/check/);
      await expect(q("insert into metas (mes, faturamento_centavos) values ('2026-10-01', -1)")).rejects.toThrow(/check/);
      const upsert = await q<{ faturamento_centavos: string }>(
        "insert into metas (mes, faturamento_centavos) values ('2026-12-01', 3500000) on conflict (owner_id, mes) do update set faturamento_centavos = excluded.faturamento_centavos returning faturamento_centavos",
      );
      expect(Number(upsert[0]!.faturamento_centavos)).toBe(3500000);
    });
  });
  it("outra usuária não vê; anônimo não acessa", async () => {
    await comoUsuaria(db, OUTRA, async () => {
      expect(await q("select * from metas")).toHaveLength(0);
      expect(await q("update metas set faturamento_centavos = 1 returning id")).toHaveLength(0);
    });
    await comoUsuaria(db, null, async () => {
      await expect(q("select * from metas")).rejects.toThrow(/permission denied/);
    });
  });
});
