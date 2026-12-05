import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Aviso } from "@/components/ui/aviso";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { ValorCalculado } from "@/components/ui/valor-calculado";
import { carregarLoja } from "@/lib/dados/loja";
import { formatarMoeda, formatarPercentual } from "@/lib/formatos";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelTaxas } from "./painel";

export const metadata: Metadata = { title: "Taxas e canais" };

export default async function PaginaTaxas() {
  const { supabase } = await obterSessao();
  let loja;
  try {
    loja = await carregarLoja(supabase);
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Taxas e canais" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const ctx = loja.contexto;
  const imposto = ctx.configuracao.aliquotaImpostoVenda;

  return (
    <>
      <CabecalhoPagina titulo="Taxas e canais" descricao="Impostos, formas de pagamento e canais de venda com as taxas que entram no preço." />
      <Cartao className="mb-5">
        <CabecalhoCartao titulo="O que entra no preço sugerido hoje" descricao="Despesas variáveis (DV): percentuais cobrados sobre o preço de venda." />
        <div className="grid gap-2 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <ValorCalculado rotulo="Imposto sobre a venda" valor={formatarPercentual(imposto)} formula="Definido em Configurações" />
          <ValorCalculado rotulo={`Pagamento${ctx.formaPadrao ? ` (${ctx.formaPadrao.nome})` : ""}`} valor={ctx.formaPadrao ? formatarPercentual(ctx.formaPadrao.taxaPercentual) : "—"} formula="Forma de pagamento marcada como padrão" />
          <ValorCalculado
            rotulo={`Canal${ctx.canalPadrao ? ` (${ctx.canalPadrao.nome})` : ""}`}
            valor={ctx.canalPadrao ? formatarPercentual(ctx.canalPadrao.taxaPercentual + ctx.canalPadrao.comissaoPercentual) : "—"}
            formula="Taxa + comissão do canal marcado como padrão"
          />
          <ValorCalculado rotulo="Total DV" valor={formatarPercentual(ctx.dv.toNumber())} formula="Imposto + pagamento + canal + comissão" destaque />
        </div>
        {ctx.taxaFixaVendaCentavos > 0 && (
          <p className="px-5 pb-4 text-xs text-texto-suave">
            Mais {formatarMoeda(ctx.taxaFixaVendaCentavos)} de taxa fixa por venda, somados ao custo de cada peça.
          </p>
        )}
        {imposto === 0 && (
          <div className="px-5 pb-5">
            <Aviso tipo="info">
              Nenhum imposto sobre a venda configurado. Se a loja paga Simples Nacional, informe a alíquota em{" "}
              <Link href="/configuracoes" className="font-semibold underline">
                Configurações
              </Link>
              .
            </Aviso>
          </div>
        )}
      </Cartao>
      <PainelTaxas formas={loja.formas} canais={loja.canais} />
    </>
  );
}
