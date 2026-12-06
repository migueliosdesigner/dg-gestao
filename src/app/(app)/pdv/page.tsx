import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { BotaoLink } from "@/components/ui/botao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir } from "@/lib/dados/consultas";
import { listarValesAbertos } from "@/lib/dados/devolucoes";
import { carregarEstoque } from "@/lib/dados/estoque";
import { carregarLoja } from "@/lib/dados/loja";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelPdv, type DadosPdv } from "./painel";

export const metadata: Metadata = { title: "Nova venda" };

export default async function PaginaPdv({ searchParams }: { searchParams: Promise<{ vale?: string }> }) {
  const { vale } = await searchParams;
  const { supabase } = await obterSessao();
  let dados: DadosPdv;
  try {
    const [loja, estoque, clientes, vales] = await Promise.all([
      carregarLoja(supabase),
      carregarEstoque(supabase),
      supabase.from("clientes").select("id, nome, telefone").eq("ativo", true).order("nome").then((r) => exigir(r, "clientes")),
      listarValesAbertos(supabase),
    ]);
    const padrao = <T extends { padrao_precificacao: boolean }>(l: T[]) => l.find((x) => x.padrao_precificacao) ?? l[0] ?? null;
    const formas = loja.formas.filter((f) => f.ativa);
    const canais = loja.canais.filter((c) => c.ativo);
    dados = {
      entradas: loja.entradas,
      imposto: Number(loja.configuracao?.aliquota_imposto_venda ?? 0),
      formas: formas.map((f) => ({ id: f.id, nome: f.nome, taxa: Number(f.taxa_percentual), taxaFixaCentavos: Number(f.taxa_fixa_centavos) })),
      canais: canais.map((c) => ({ id: c.id, nome: c.nome, taxa: Number(c.taxa_percentual), comissao: Number(c.comissao_percentual) })),
      formaPadrao: padrao(formas)?.id ?? null,
      canalPadrao: padrao(canais)?.id ?? null,
      pecas: estoque.pecas.filter((p) => p.ativo),
      clientes,
      vales: vales.map((v) => ({ id: v.id, rotulo: `Vale nº ${v.numero}${v.cliente ? ` · ${v.cliente}` : ""}`, saldoCentavos: v.saldoCentavos, clienteId: v.clienteId })),
      valeInicial: vales.some((v) => v.id === vale) ? vale! : null,
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Nova venda" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return (
    <>
      <CabecalhoPagina
        titulo="Nova venda"
        acoes={
          <BotaoLink href="/pdv/pedidos" variante="secundario">
            <ReceiptText size={16} aria-hidden /> Vendas feitas
          </BotaoLink>
        }
      />
      <PainelPdv {...dados} />
    </>
  );
}
