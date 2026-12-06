import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { listarCategorias, listarFornecedores } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { obterSessao } from "@/lib/supabase/sessao";
import { FormularioProduto } from "../formulario";
import { sufixoAleatorio } from "@/lib/produtos/sku";
import { CadastroRapido } from "./rapido";

export const metadata: Metadata = { title: "Nova peça" };

const voltarProdutos = (
  <Link
    href="/produtos"
    className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto"
  >
    <ArrowLeft size={13} aria-hidden /> Peças e preços
  </Link>
);

export default async function PaginaNovoProduto({ searchParams }: { searchParams: Promise<{ completo?: string }> }) {
  const completo = (await searchParams).completo === "1";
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
        <CabecalhoPagina titulo="Nova peça" voltar={voltarProdutos} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, categorias, fornecedores } = dados;
  const cats = categorias.map((c) => ({ id: c.id, nome: c.nome }));
  const forns = fornecedores.filter((f) => f.ativo).map((f) => ({ id: f.id, nome: f.nome_fantasia || f.nome }));
  const alternar = (
    <Link href={completo ? "/produtos/novo" : "/produtos/novo?completo=1"} className="text-xs font-semibold text-marrom underline">
      {completo ? "Voltar ao cadastro rápido" : "Cadastro completo"}
    </Link>
  );
  return (
    <>
      <CabecalhoPagina titulo="Nova peça" voltar={voltarProdutos} acoes={alternar} />
      {completo ? (
        <FormularioProduto uid={uid} produto={null} variantes={[]} fotos={[]} entradas={loja.entradas} categorias={cats} fornecedores={forns} />
      ) : (
        <CadastroRapido uid={uid} entradas={loja.entradas} categorias={cats} fornecedores={forns} sufixo={sufixoAleatorio()} />
      )}
    </>
  );
}
