import { FileSpreadsheet, Download } from "lucide-react";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { BotaoLink, classesBotao } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { listarCategorias } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { canalDeLinha, despesaDeLinha, escolherPadrao, formaDeLinha } from "@/lib/dados/mapeadores";
import { obterSessao } from "@/lib/supabase/sessao";
import { ListaCategorias } from "./categorias";
import { FormularioConfiguracoes } from "./formulario";

export const metadata: Metadata = { title: "Configurações" };

export default async function PaginaConfiguracoes() {
  const { supabase } = await obterSessao();
  let dados;
  try {
    const [loja, catProduto, catDespesa] = await Promise.all([
      carregarLoja(supabase),
      listarCategorias(supabase, "produto"),
      listarCategorias(supabase, "despesa"),
    ]);
    dados = { loja, catProduto, catDespesa };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Configurações" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, catProduto, catDespesa } = dados;

  return (
    <>
      <CabecalhoPagina
        titulo="Configurações"
        descricao="Parâmetros da loja usados em todos os cálculos de preço."
        acoes={
          <>
            <BotaoLink href="/configuracoes/importar" variante="secundario">
              <FileSpreadsheet size={16} aria-hidden /> Importar planilha
            </BotaoLink>
            <a href="/api/planilha" download className={classesBotao("secundario")}>
              <Download size={16} aria-hidden /> Baixar planilha atualizada
            </a>
          </>
        }
      />
      <FormularioConfiguracoes
        configuracao={loja.configuracao}
        despesas={loja.despesas.map(despesaDeLinha)}
        formaPadrao={formaDeLinha(escolherPadrao(loja.formas, (f) => f.ativa))}
        canalPadrao={canalDeLinha(escolherPadrao(loja.canais, (c) => c.ativo))}
      />
      <Cartao className="mt-5">
        <CabecalhoCartao titulo="Categorias" descricao="Usadas para filtrar produtos e agrupar despesas nos relatórios." />
        <div className="grid gap-6 p-5 md:grid-cols-2">
          <ListaCategorias tipo="produto" titulo="Produtos" categorias={catProduto} />
          <ListaCategorias tipo="despesa" titulo="Despesas" categorias={catDespesa} />
        </div>
      </Cartao>
    </>
  );
}
