// Baixa todas as fotos do bucket "produtos" para uma pasta (usado pelo backup diário).
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/backup-fotos.mjs pasta-destino
// A chave secreta só existe nos segredos do GitHub; nunca no site nem no repositório.
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const destino = process.argv[2] ?? "fotos";
const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chave) {
  console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const storage = createClient(url, chave, { auth: { persistSession: false } }).storage.from("produtos");

async function listar(prefixo) {
  const arquivos = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.list(prefixo, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw error;
    for (const item of data) {
      const caminho = prefixo ? `${prefixo}/${item.name}` : item.name;
      if (item.id === null) arquivos.push(...(await listar(caminho))); // pasta
      else arquivos.push(caminho);
    }
    if (data.length < 1000) return arquivos;
  }
}

const caminhos = await listar("");
let bytes = 0;
for (const caminho of caminhos) {
  const { data, error } = await storage.download(caminho);
  if (error) throw new Error(`${caminho}: ${error.message}`);
  const buf = Buffer.from(await data.arrayBuffer());
  bytes += buf.length;
  const alvo = join(destino, caminho);
  mkdirSync(dirname(alvo), { recursive: true });
  writeFileSync(alvo, buf);
}
mkdirSync(destino, { recursive: true });
writeFileSync(join(destino, "lista.txt"), caminhos.join("\n"));
console.log(`${caminhos.length} foto(s), ${(bytes / 1024 / 1024).toFixed(1)} MB`);
