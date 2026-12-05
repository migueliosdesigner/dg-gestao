import { AlertTriangle, Gauge, Percent, Plus, Scale, Upload } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Aviso } from "@/components/ui/aviso";
import { BotaoLink } from "@/components/ui/botao";
import { CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir, listarCategorias, listarFornecedores } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { produtoParaPrecificar } from "@/lib/dados/mapeadores";
import { listarProdutos } from "@/lib/dados/produtos";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { formatarMoeda, formatarMultiplicador, formatarPercentual } from "@/lib/formatos";
import { numerosProduto, resumirProdutos } from "@/lib/produtos/linhas";
import { obterSessao } from "@/lib/supabase/sessao";
import { TabelaProdutos } from "./tabela";

export const metadata: Metadata = { title: "Produtos e precificação" };

const STATUS_FILTRO = ["prejuizo", "abaixo_margem", "dentro_margem", "acima_margem", "dados_insuficientes", "problemas"] as const;

export default async function PaginaProdutos({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const sp = await searchParams;
  const statusInicial = STATUS_FILTRO.find((s) => s === sp.status) ?? "";
  const { supabase } = await obterSessao();
  let dados;
  try {
    const [loja, produtos, categorias, fornecedores, pendentes] = await Promise.all([
      carregarLoja(supabase),
      listarProdutos(supabase),
      listarCategorias(supabase, "produto"),
      listarFornecedores(supabase),
      supabase
        .from("eventos_recalculo")
        .select("id, descricao, criado_em", { count: "exact" })
        .is("revisado_em", null)
        .order("criado_em", { ascending: false })
        .limit(1)
        .then((r) => ({ ultimo: exigir(r, "reajustes pendentes")[0] ?? null, total: r.count ?? 0 })),
    ]);
    dados = { loja, produtos, categorias, fornecedores, pendentes };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Produtos e precificação" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { loja, produtos, categorias, fornecedores, pendentes } = dados;
  const ctx = loja.contexto;
  const ativos = produtos.filter((p) => p.ativo);
  const resumo = resumirProdutos(ativos.map((p) => numerosProduto(produtoParaPrecificar(p), ctx)));
  const porPeca = ctx.rateio.metodo === "valor_por_peca";
  const formas = loja.formas.filter((f) => f.ativa).map((f) => ({ id: f.id, nome: f.nome, taxaPercentual: Number(f.taxa_percentual), taxaFixaCentavos: Number(f.taxa_fixa_centavos) }));

  return (
    <>
      <CabecalhoPagina
        titulo="Produtos e precificação"
        descricao="Formação de preço com rateio das despesas fixas, impostos e taxas, markup e simulação por peça."
        acoes={
          <>
            <BotaoLink variante="secundario" href="/configuracoes/importar">
              <Upload size={15} aria-hidden /> Importar
            </BotaoLink>
            <BotaoLink variante="secundario" href="/produtos/reajuste">
              <Scale size={15} aria-hidden /> Reajustar em lote
            </BotaoLink>
            <BotaoLink href="/produtos/novo">
              <Plus size={16} aria-hidden /> Novo produto
            </BotaoLink>
          </>
        }
      />

      {pendentes.total > 0 && pendentes.ultimo && (
        <div className="mb-5">
          <Aviso tipo="alerta">
            {pendentes.total === 1 ? "Há 1 relatório de reajuste" : `Há ${pendentes.total} relatórios de reajuste`} esperando sua revisão. Último: {pendentes.ultimo.descricao}.{" "}
            <Link href={pendentes.total === 1 ? `/reajustes/${pendentes.ultimo.id}` : "/reajustes"} className="font-semibold underline">
              Revisar
            </Link>
          </Aviso>
        </div>
      )}
      {ctx.duplicidades.length > 0 && (
        <div className="mb-5">
          <Aviso tipo="alerta">Há taxas que parecem repetidas no preço. Confira em <Link href="/taxas" className="font-semibold underline">Taxas e canais</Link>.</Aviso>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoKpi rotulo="Markup médio praticado" valor={formatarMultiplicador(resumo.markupMedio)} icone={Gauge} tipo="estimado" detalhe="Preço ÷ custos diretos, produtos ativos" />
        <CartaoKpi rotulo="Margem líquida média" valor={formatarPercentual(resumo.margemMedia, 1)} icone={Percent} tipo="estimado" detalhe={`Meta padrão: ${formatarPercentual(ctx.configuracao.margemPadrao, 0)}`} />
        <CartaoKpi
          rotulo={porPeca ? "Fixo por peça" : "Rateio fixo"}
          valor={porPeca ? formatarMoeda(ctx.rateio.valorPorPecaCentavos ? arredondarCentavos(ctx.rateio.valorPorPecaCentavos) : null) : formatarPercentual(ctx.rateio.rf?.toNumber() ?? null, 1)}
          icone={Scale}
          tipo="estimado"
          detalhe={porPeca ? "Despesas fixas em cada peça" : "Do preço de cada peça"}
        />
        <CartaoKpi
          rotulo="Peças abaixo da margem"
          valor={`${resumo.abaixoDaMargem + resumo.emPrejuizo} SKUs`}
          icone={AlertTriangle}
          destaque={resumo.emPrejuizo > 0 ? "alerta" : "normal"}
          detalhe={resumo.emPrejuizo > 0 ? `${resumo.emPrejuizo} com prejuízo` : resumo.semDados > 0 ? `${resumo.semDados} sem dados suficientes` : "Nenhuma com prejuízo"}
        />
      </div>

      <TabelaProdutos
        statusInicial={statusInicial}
        produtos={produtos}
        entradas={loja.entradas}
        formas={formas}
        categorias={categorias.map((c) => ({ id: c.id, nome: c.nome }))}
        fornecedores={fornecedores.map((f) => ({ id: f.id, nome: f.nome_fantasia || f.nome }))}
      />
    </>
  );
}
