import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { produtoParaRecalculo } from "@/lib/dados/mapeadores";
import { obterSessao } from "@/lib/supabase/sessao";
import { ReajusteLote } from "./lote";

export const metadata: Metadata = { title: "Reajuste em lote" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const voltar = (
  <Link
    href="/produtos"
    className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto"
  >
    <ArrowLeft size={13} aria-hidden /> Produtos
  </Link>
);

export default async function PaginaReajusteLote({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const { ids } = await searchParams;
  const lista = (ids ?? "").split(",").filter((i) => UUID.test(i));
  const { supabase } = await obterSessao();
  let dados;
  try {
    let q = supabase.from("produtos").select("*").order("nome");
    q = lista.length > 0 ? q.in("id", lista) : q.eq("ativo", true);
    const [loja, produtos] = await Promise.all([
      carregarLoja(supabase),
      q.then((r) => exigir(r, "produtos")),
    ]);
    dados = { loja, produtos };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Reajuste em lote" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, produtos } = dados;
  return (
    <>
      <CabecalhoPagina
        titulo="Reajuste em lote"
        voltar={voltar}
        descricao={
          <>
            {lista.length > 0
              ? "Produtos selecionados na tabela."
              : "Todos os produtos ativos. Para escolher, marque os produtos na tabela."}{" "}
            <Link href="/reajustes" className="underline">
              Ver relatórios anteriores
            </Link>
          </>
        }
      />
      <ReajusteLote
        produtos={produtos.map(produtoParaRecalculo)}
        entradas={loja.entradas}
      />
    </>
  );
}
