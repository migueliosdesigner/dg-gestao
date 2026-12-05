// Gera src/lib/supabase/database.types.ts a partir das migrations, sem precisar de um projeto Supabase.
// Roda as migrations num Postgres embarcado (PGlite), lê o catálogo e escreve os tipos no formato
// do `supabase gen types typescript`. Depois de criar o projeto real, prefira:
//   npx supabase gen types typescript --project-id <id> --schema public > src/lib/supabase/database.types.ts
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const pastaMigrations = join(raiz, "supabase", "migrations");
const destino = join(raiz, "src", "lib", "supabase", "database.types.ts");

const db = new PGlite();

// Simula o mínimo do Supabase: schema auth, auth.users, auth.uid() e os papéis.
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create role anon; create role authenticated;
`);

for (const arquivo of readdirSync(pastaMigrations).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(pastaMigrations, arquivo), "utf8"));
}

const tipoTs = (udt) => {
  if (["int2", "int4", "int8", "numeric", "float4", "float8"].includes(udt)) return "number";
  if (udt === "bool") return "boolean";
  if (udt === "json" || udt === "jsonb") return "Json";
  if (udt.startsWith("_")) return `${tipoTs(udt.slice(1))}[]`;
  return "string"; // uuid, text, bpchar, date, timestamptz...
};

const { rows: colunas } = await db.query(`
  select c.table_name, c.column_name, c.udt_name, c.is_nullable, c.column_default, c.is_identity,
         c.identity_generation, c.is_generated, t.table_type
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
   where c.table_schema = 'public'
   order by c.table_name, c.ordinal_position`);

const { rows: fks } = await db.query(`
  select con.conname, rel.relname as tabela, frel.relname as referenciada,
         array_agg(att.attname order by k.ord) as colunas,
         array_agg(fatt.attname order by k.ord) as colunas_ref,
         (select count(*) from pg_constraint u
           where u.conrelid = con.conrelid and u.contype in ('p','u')
             and u.conkey::int[] @> con.conkey::int[] and u.conkey::int[] <@ con.conkey::int[]) > 0 as um_para_um
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace n on n.oid = rel.relnamespace
    join pg_class frel on frel.oid = con.confrelid
    join pg_namespace fn on fn.oid = frel.relnamespace
    cross join lateral unnest(con.conkey, con.confkey) with ordinality as k(col, fcol, ord)
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = k.col
    join pg_attribute fatt on fatt.attrelid = con.confrelid and fatt.attnum = k.fcol
   where con.contype = 'f' and n.nspname = 'public' and fn.nspname = 'public'
   group by con.conname, rel.relname, frel.relname, con.conrelid, con.conkey
   order by con.conname`);

const { rows: funcoes } = await db.query(`
  select p.proname, pg_get_function_arguments(p.oid) as args_def,
         coalesce(p.proargnames, '{}') as nomes, p.proargtypes::regtype[]::text[] as tipos,
         p.pronargdefaults as qtd_padrao, format_type(p.prorettype, null) as retorno
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and format_type(p.prorettype, null) <> 'trigger'
   order by p.proname`);

const pgParaUdt = {
  uuid: "uuid", text: "text", jsonb: "jsonb", json: "json", bigint: "int8", integer: "int4",
  numeric: "numeric", boolean: "bool", date: "date", "timestamp with time zone": "timestamptz",
};

const porTabela = new Map();
for (const c of colunas) {
  if (!porTabela.has(c.table_name)) porTabela.set(c.table_name, { tipo: c.table_type, colunas: [] });
  porTabela.get(c.table_name).colunas.push(c);
}

const ind = (n) => "  ".repeat(n);
const linhasRel = (tabela) => {
  const rels = fks.filter((f) => f.tabela === tabela);
  if (rels.length === 0) return "[]";
  return `[\n${rels
    .map(
      (f) =>
        `${ind(5)}{\n${ind(6)}foreignKeyName: "${f.conname}"\n${ind(6)}columns: [${f.colunas.map((c) => `"${c}"`).join(", ")}]\n` +
        `${ind(6)}isOneToOne: ${f.um_para_um}\n${ind(6)}referencedRelation: "${f.referenciada}"\n` +
        `${ind(6)}referencedColumns: [${f.colunas_ref.map((c) => `"${c}"`).join(", ")}]\n${ind(5)}},`,
    )
    .join("\n")}\n${ind(4)}]`;
};

const blocoTabela = (nome, info, ehView) => {
  const row = info.colunas
    .map((c) => `${ind(5)}${c.column_name}: ${tipoTs(c.udt_name)}${ehView || c.is_nullable === "YES" ? " | null" : ""}`)
    .join("\n");
  if (ehView) {
    return `${ind(3)}${nome}: {\n${ind(4)}Row: {\n${row}\n${ind(4)}}\n${ind(4)}Relationships: ${linhasRel(nome)}\n${ind(3)}}`;
  }
  const campo = (c, modo) => {
    const t = `${tipoTs(c.udt_name)}${c.is_nullable === "YES" ? " | null" : ""}`;
    const sempreGerada = c.identity_generation === "ALWAYS" || c.is_generated === "ALWAYS";
    if (sempreGerada) return `${ind(5)}${c.column_name}?: never`;
    const opcional = modo === "Update" || c.is_nullable === "YES" || c.column_default !== null || c.is_identity === "YES";
    return `${ind(5)}${c.column_name}${opcional ? "?" : ""}: ${t}`;
  };
  return (
    `${ind(3)}${nome}: {\n` +
    `${ind(4)}Row: {\n${row}\n${ind(4)}}\n` +
    `${ind(4)}Insert: {\n${info.colunas.map((c) => campo(c, "Insert")).join("\n")}\n${ind(4)}}\n` +
    `${ind(4)}Update: {\n${info.colunas.map((c) => campo(c, "Update")).join("\n")}\n${ind(4)}}\n` +
    `${ind(4)}Relationships: ${linhasRel(nome)}\n${ind(3)}}`
  );
};

const tabelas = [...porTabela].filter(([, i]) => i.tipo === "BASE TABLE").map(([n, i]) => blocoTabela(n, i, false));
const views = [...porTabela].filter(([, i]) => i.tipo === "VIEW").map(([n, i]) => blocoTabela(n, i, true));

const blocoFuncao = (f) => {
  const qtd = f.tipos.length;
  const args = f.tipos.map((t, i) => {
    const temPadrao = i >= qtd - f.qtd_padrao;
    return `${ind(5)}${f.nomes[i]}${temPadrao ? "?" : ""}: ${tipoTs(pgParaUdt[t] ?? t)}`;
  });
  return (
    `${ind(3)}${f.proname}: {\n${ind(4)}Args: ${args.length ? `{\n${args.join("\n")}\n${ind(4)}}` : "never"}\n` +
    `${ind(4)}Returns: ${tipoTs(pgParaUdt[f.retorno] ?? f.retorno)}\n${ind(3)}}`
  );
};

const saida = `// Gerado por scripts/gerar-tipos-locais.mjs a partir de supabase/migrations. Não edite à mão.
// Com o projeto Supabase criado, pode ser substituído pela saída de \`supabase gen types typescript\`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
${tabelas.join("\n")}
    }
    Views: {
${views.join("\n")}
    }
    Functions: {
${funcoes.map(blocoFuncao).join("\n")}
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof (PublicSchema["Tables"] & PublicSchema["Views"])> =
  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never

export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]

export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
`;

writeFileSync(destino, saida);
console.log(`Tipos gerados em ${destino}: ${tabelas.length} tabelas, ${views.length} views, ${funcoes.length} funções.`);
await db.close();
