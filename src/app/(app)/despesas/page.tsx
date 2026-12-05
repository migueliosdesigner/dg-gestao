import { CalendarClock, Percent, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { listarCategorias } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { formatarMoeda, formatarPercentual } from "@/lib/formatos";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelDespesas } from "./painel";

export const metadata: Metadata = { title: "Despesas" };

export default async function PaginaDespesas() {
  const { supabase } = await obterSessao();
  let dados;
  try {
    const [loja, categorias] = await Promise.all([carregarLoja(supabase), listarCategorias(supabase, "despesa")]);
    dados = { loja, categorias };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Despesas" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, categorias } = dados;
  const ctx = loja.contexto;
  const fixas = arredondarCentavos(ctx.despesasFixasMensaisCentavos);
  const ativas = loja.despesas.filter((d) => d.ativa);
  const porPeca = ctx.rateio.metodo === "valor_por_peca";

  return (
    <>
      <CabecalhoPagina titulo="Despesas" descricao="Despesas fixas da loja, convertidas para o mês e rateadas no preço das peças." />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Despesas fixas por mês" valor={formatarMoeda(fixas)} icone={Wallet} tipo="estimado" detalhe="Ativas, convertidas para mês" />
        <CartaoKpi
          rotulo={porPeca ? "Valor fixo por peça" : "Rateio sobre o preço"}
          valor={
            porPeca
              ? formatarMoeda(ctx.rateio.valorPorPecaCentavos === null ? null : arredondarCentavos(ctx.rateio.valorPorPecaCentavos))
              : ctx.rateio.rf === null
                ? "—"
                : formatarPercentual(ctx.rateio.rf.toNumber(), 1)
          }
          icone={Percent}
          tipo="estimado"
          detalhe={porPeca ? (ctx.rateio.manual ? "Valor digitado em Configurações" : "Fixas ÷ peças previstas") : ctx.rateio.rf === null ? "Informe o faturamento em Configurações" : "Fixas ÷ faturamento de referência"}
          destaque={!porPeca && ctx.rateio.rf === null && fixas > 0 ? "alerta" : "normal"}
        />
        <CartaoKpi rotulo="Despesas ativas" valor={ativas.length} icone={Receipt} detalhe={`${loja.despesas.length - ativas.length} inativas`} />
        <CartaoKpi
          rotulo="Faturamento de referência"
          valor={formatarMoeda(loja.configuracao ? Number(loja.configuracao.faturamento_referencia_centavos) : null)}
          icone={CalendarClock}
          detalhe="Definido em Configurações"
        />
      </div>
      <PainelDespesas despesas={loja.despesas} categorias={categorias} />
    </>
  );
}
