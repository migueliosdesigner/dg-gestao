import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir } from "@/lib/dados/consultas";
import { obterSessao } from "@/lib/supabase/sessao";
import { Importador } from "./importador";

export const metadata: Metadata = { title: "Importar planilha" };

const voltar = (
  <Link href="/configuracoes" className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto">
    <ArrowLeft size={13} aria-hidden /> Configurações
  </Link>
);

export default async function PaginaImportar() {
  const { supabase } = await obterSessao();
  let skus: string[];
  try {
    skus = exigir(await supabase.from("produtos").select("sku"), "produtos").map((p) => p.sku);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Importar planilha" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return (
    <>
      <CabecalhoPagina titulo="Importar planilha" voltar={voltar} descricao="Traz os produtos da aba Precificação da planilha Excel: código, nome, categoria, fornecedor, custos, margem e preço." />
      <Importador skusExistentes={skus} />
    </>
  );
}
