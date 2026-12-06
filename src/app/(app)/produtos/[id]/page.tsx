import { ArrowLeft, History, Tags } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CompartilharPeca } from "@/components/produtos/compartilhar-peca";
import { BotaoLink } from "@/components/ui/botao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import { listarCategorias, listarFornecedores } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { carregarProduto } from "@/lib/dados/produtos";
import { formatarDataHora, formatarMoeda } from "@/lib/formatos";
import { textoCompartilharPeca } from "@/lib/produtos/compartilhar";
import { obterSessao } from "@/lib/supabase/sessao";
import { FormularioProduto } from "../formulario";
import { BotaoExcluirProduto } from "./excluir";

export const metadata: Metadata = { title: "Produto" };

const CAMPOS: Record<string, string> = {
  custo_aquisicao: "Custo de compra",
  frete: "Frete",
  embalagem: "Embalagem",
  outros_custos: "Outros custos",
  preco_praticado: "Preço praticado",
  margem_desejada: "Margem desejada",
};

const voltar = (
  <Link href="/produtos" className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto">
    <ArrowLeft size={13} aria-hidden /> Produtos
  </Link>
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaProduto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, uid } = await obterSessao();
  let dados;
  try {
    const [loja, completo, categorias, fornecedores] = await Promise.all([carregarLoja(supabase), carregarProduto(supabase, id), listarCategorias(supabase, "produto"), listarFornecedores(supabase)]);
    dados = { loja, completo, categorias, fornecedores };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Produto" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, completo, categorias, fornecedores } = dados;
  if (!completo) notFound();
  const { produto, variantes, historico } = completo;

  return (
    <>
      <CabecalhoPagina titulo={produto.nome} voltar={voltar} descricao={`SKU ${produto.sku}`} acoes={
          <>
            <CompartilharPeca nome={produto.nome} fotoUrl={completo.foto} texto={textoCompartilharPeca({ nome: produto.nome, precoCentavos: produto.preco_praticado_centavos === null ? null : Number(produto.preco_praticado_centavos), variantes: variantes.map((v) => ({ tamanho: v.tamanho, cor: v.cor, saldo: Number(v.saldo), ativo: v.ativo })) })} />
            <BotaoLink href={`/estoque/etiquetas?peca=${produto.id}`} variante="secundario">
              <Tags size={16} aria-hidden /> Etiquetas
            </BotaoLink>
            <BotaoExcluirProduto id={produto.id} nome={produto.nome} />
          </>
        }
      />
      <FormularioProduto
        key={`${produto.id}-${produto.atualizado_em}`}
        uid={uid}
        produto={produto}
        variantes={variantes}
        fotos={completo.fotos}
        entradas={loja.entradas}
        categorias={categorias.map((c) => ({ id: c.id, nome: c.nome }))}
        fornecedores={fornecedores.filter((f) => f.ativo || f.id === produto.fornecedor_id).map((f) => ({ id: f.id, nome: f.nome_fantasia || f.nome }))}
      />

      <Cartao className="mt-5">
        <CabecalhoCartao titulo="Histórico de custos e preços" descricao="Gravado automaticamente a cada mudança. Nunca é apagado nem editado." />
        {historico.length === 0 ? (
          <p className="flex items-center gap-2 p-5 text-sm text-texto-suave">
            <History size={15} aria-hidden /> Nenhuma mudança registrada ainda.
          </p>
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Quando</Th>
                <Th>Campo</Th>
                <Th alinhar="direita">De</Th>
                <Th alinhar="direita">Para</Th>
                <Th>Motivo</Th>
              </tr>
            </thead>
            <tbody>
              {historico.map((h) => (
                <tr key={h.id}>
                  <Td className="whitespace-nowrap text-texto-suave">{formatarDataHora(h.criado_em)}</Td>
                  <Td>{CAMPOS[h.campo] ?? h.campo}</Td>
                  <Td alinhar="direita" className="numeros text-texto-suave">{formatarMoeda(h.valor_anterior_centavos)}</Td>
                  <Td alinhar="direita" className="numeros font-semibold">{formatarMoeda(h.valor_novo_centavos)}</Td>
                  <Td className="text-texto-suave">{h.motivo ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
      </Cartao>
    </>
  );
}
