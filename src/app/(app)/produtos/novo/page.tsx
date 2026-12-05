import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { listarCategorias, listarFornecedores } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { obterSessao } from "@/lib/supabase/sessao";
import { FormularioProduto } from "../formulario";

export const metadata: Metadata = { title: "Novo produto" };

const voltarProdutos = (
  <Link
    href="/produtos"
    className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto"
  >
    <ArrowLeft size={13} aria-hidden /> Produtos
  </Link>
);

export default async function PaginaNovoProduto() {
  const { supabase, uid } = await obterSessao();
  let dados;
  try {
    const [loja, categorias, fornecedores] = await Promise.all([
      carregarLoja(supabase),
      listarCategorias(supabase, "produto"),
      listarFornecedores(supabase),
    ]);
    dados = { loja, categorias, fornecedores };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Novo produto" voltar={voltarProdutos} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, categorias, fornecedores } = dados;
  return (
    <>
      <CabecalhoPagina
        titulo="Novo produto"
        voltar={voltarProdutos}
        descricao="O preço sugerido é calculado enquanto você digita."
      />
      <FormularioProduto
        uid={uid}
        produto={null}
        variantes={[]}
        foto={null}
        entradas={loja.entradas}
        categorias={categorias.map((c) => ({ id: c.id, nome: c.nome }))}
        fornecedores={fornecedores
          .filter((f) => f.ativo)
          .map((f) => ({ id: f.id, nome: f.nome_fantasia || f.nome }))}
      />
    </>
  );
}
