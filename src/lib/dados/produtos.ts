import "server-only";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { exigir } from "./consultas";
import type { LinhaProduto, LinhaVariante } from "./mapeadores";

export const BUCKET_FOTOS = "produtos";

/** imagem_url guarda o caminho no Storage ("uid/arquivo.webp"); links http antigos passam direto. */
export async function assinarFotos(supabase: ClienteSupabase, caminhos: (string | null)[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const doStorage = [...new Set(caminhos.filter((c): c is string => !!c && !/^https?:\/\//.test(c)))];
  for (const c of caminhos) if (c && /^https?:\/\//.test(c)) mapa.set(c, c);
  if (doStorage.length === 0) return mapa;
  const { data } = await supabase.storage.from(BUCKET_FOTOS).createSignedUrls(doStorage, 60 * 60);
  for (const item of data ?? []) if (item.path && item.signedUrl) mapa.set(item.path, item.signedUrl);
  return mapa;
}

export interface ProdutoDaLista extends LinhaProduto {
  categoria_nome: string | null;
  fornecedor_nome: string | null;
  variantes: number;
  estoque: number;
  foto: string | null;
}

export async function listarProdutos(supabase: ClienteSupabase): Promise<ProdutoDaLista[]> {
  const [produtos, categorias, fornecedores, saldos] = await Promise.all([
    supabase.from("produtos").select("*").order("nome").then((r) => exigir(r, "produtos")),
    supabase.from("categorias").select("id, nome").eq("tipo", "produto").then((r) => exigir(r, "categorias")),
    supabase.from("fornecedores").select("id, nome, nome_fantasia").then((r) => exigir(r, "fornecedores")),
    supabase.from("estoque_saldos").select("produto_id, saldo").then((r) => exigir(r, "estoque")),
  ]);
  const cat = new Map(categorias.map((c) => [c.id, c.nome]));
  const forn = new Map(fornecedores.map((f) => [f.id, f.nome_fantasia || f.nome]));
  const porProduto = new Map<string, { variantes: number; estoque: number }>();
  for (const s of saldos) {
    if (!s.produto_id) continue;
    const atual = porProduto.get(s.produto_id) ?? { variantes: 0, estoque: 0 };
    atual.variantes += 1;
    atual.estoque += Number(s.saldo ?? 0);
    porProduto.set(s.produto_id, atual);
  }
  const fotos = await assinarFotos(supabase, produtos.map((p) => p.imagem_url));
  return produtos.map((p) => ({
    ...p,
    categoria_nome: p.categoria_id ? (cat.get(p.categoria_id) ?? null) : null,
    fornecedor_nome: p.fornecedor_id ? (forn.get(p.fornecedor_id) ?? null) : null,
    variantes: porProduto.get(p.id)?.variantes ?? 0,
    estoque: porProduto.get(p.id)?.estoque ?? 0,
    foto: p.imagem_url ? (fotos.get(p.imagem_url) ?? null) : null,
  }));
}

export interface ProdutoCompleto {
  produto: LinhaProduto;
  variantes: (LinhaVariante & { saldo: number })[];
  foto: string | null;
  /** Todas as fotos na ordem (a primeira é a principal), com link temporário para mostrar. */
  fotos: { caminho: string; url: string }[];
  historico: { id: string; campo: string; valor_anterior_centavos: number | null; valor_novo_centavos: number | null; motivo: string | null; criado_em: string }[];
}

export async function carregarProduto(supabase: ClienteSupabase, id: string): Promise<ProdutoCompleto | null> {
  const { data: produto, error } = await supabase.from("produtos").select("*").eq("id", id).maybeSingle();
  if (error) exigir({ data: null, error }, "produto");
  if (!produto) return null;
  const [variantes, saldos, historico, fotos] = await Promise.all([
    supabase.from("produto_variantes").select("*").eq("produto_id", id).order("sku").then((r) => exigir(r, "variantes")),
    supabase.from("estoque_saldos").select("variante_id, saldo").eq("produto_id", id).then((r) => exigir(r, "estoque")),
    supabase
      .from("historico_precos")
      .select("id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, criado_em")
      .eq("produto_id", id)
      .order("criado_em", { ascending: false })
      .limit(50)
      .then((r) => exigir(r, "histórico")),
    assinarFotos(supabase, [produto.imagem_url, ...(produto.fotos ?? [])]),
  ]);
  const caminhosFotos = produto.fotos?.length ? produto.fotos : produto.imagem_url ? [produto.imagem_url] : [];
  const saldo = new Map(saldos.map((s) => [s.variante_id, Number(s.saldo ?? 0)]));
  return {
    produto,
    variantes: variantes.map((v) => ({ ...v, saldo: saldo.get(v.id) ?? 0 })),
    foto: produto.imagem_url ? (fotos.get(produto.imagem_url) ?? null) : null,
    fotos: caminhosFotos.flatMap((c) => (fotos.get(c) ? [{ caminho: c, url: fotos.get(c)! }] : [])),
    historico: historico.map((h) => ({
      ...h,
      valor_anterior_centavos: h.valor_anterior_centavos === null ? null : Number(h.valor_anterior_centavos),
      valor_novo_centavos: h.valor_novo_centavos === null ? null : Number(h.valor_novo_centavos),
    })),
  };
}
