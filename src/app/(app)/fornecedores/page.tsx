import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir, listarFornecedores } from "@/lib/dados/consultas";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelFornecedores, type FornecedorComContagem } from "./painel";

export const metadata: Metadata = { title: "Fornecedores" };

export default async function PaginaFornecedores() {
  const { supabase } = await obterSessao();
  let lista: FornecedorComContagem[];
  try {
    const [fornecedores, produtos] = await Promise.all([
      listarFornecedores(supabase),
      supabase.from("produtos").select("fornecedor_id").not("fornecedor_id", "is", null).then((r) => exigir(r, "produtos")),
    ]);
    const contagem = new Map<string, number>();
    for (const p of produtos) if (p.fornecedor_id) contagem.set(p.fornecedor_id, (contagem.get(p.fornecedor_id) ?? 0) + 1);
    lista = fornecedores.map((f) => ({ ...f, produtos: contagem.get(f.id) ?? 0 }));
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Fornecedores" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return (
    <>
      <CabecalhoPagina titulo="Fornecedores" descricao="Marcas e confecções de quem a loja compra." />
      <PainelFornecedores fornecedores={lista} />
    </>
  );
}
