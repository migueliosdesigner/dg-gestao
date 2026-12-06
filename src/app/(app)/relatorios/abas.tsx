import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Cartao, CabecalhoCartao, CartaoKpi } from "@/components/ui/cartao";
import { Explicacao } from "@/components/ui/explicacao";
import { Etiqueta, Selo } from "@/components/ui/selo";
import type { DadosAnalise } from "@/lib/dados/analise";
import { formatarData, formatarMoeda, formatarNumero, formatarPercentual } from "@/lib/formatos";
import { curvaABC, resumoABC, type ClasseABC } from "@/lib/relatorios/abc";
import { pctCsv, reaisCsv } from "@/lib/relatorios/csv";
import { montarDRE, type DRE } from "@/lib/relatorios/dre";
import { EXPLICACOES } from "@/lib/relatorios/explicacoes";
import { descontoSemPrejuizo } from "@/lib/relatorios/promocao";
import { analisarGiro, DIAS_PARADA_PADRAO, type LinhaGiro } from "@/lib/relatorios/giro";
import { mesDoDia, nomeDoMes, ultimosMeses } from "@/lib/relatorios/periodo";
import { PERIODOS_RELATORIO, type PeriodoRelatorio } from "@/lib/relatorios/periodos";
import { agruparVendas, diaDaVenda, noPeriodo, resumirVendas, type Grupo, type ItemAnalise, type PedidoAnalise } from "@/lib/relatorios/vendas";
import { TabelaRelatorio, type ColunaRelatorio } from "./tabela";

export const AGRUPAMENTOS = [
  { valor: "dia", rotulo: "Por dia" },
  { valor: "mes", rotulo: "Por mês" },
  { valor: "produto", rotulo: "Por produto" },
  { valor: "categoria", rotulo: "Por categoria" },
  { valor: "tamanho", rotulo: "Por tamanho" },
  { valor: "cor", rotulo: "Por cor" },
  { valor: "cliente", rotulo: "Por cliente" },
  { valor: "forma", rotulo: "Por forma de pagamento" },
  { valor: "canal", rotulo: "Por canal" },
] as const;
export type Agrupamento = (typeof AGRUPAMENTOS)[number]["valor"];

export const DIAS_GIRO = [30, 90, 180] as const;

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const rotuloPeriodo = (p: PeriodoRelatorio) => PERIODOS_RELATORIO.find((x) => x.valor === p)!.rotulo.toLowerCase();
const doPeriodo = (dados: DadosAnalise, de: string | null, ate: string) => noPeriodo(dados.pedidos, de ?? "0000-01-01", ate);
const sufixoArquivo = (de: string | null, ate: string) => `${de ?? "inicio"}_a_${ate}`;

function Chips({ itens }: { itens: { rotulo: string; href: string; ativo: boolean }[] }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto px-5 pt-4 pb-1">
      {itens.map((i) => (
        <Link key={i.rotulo} href={i.href} aria-current={i.ativo ? "page" : undefined} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${i.ativo ? "border-caramelo bg-calculado text-marrom" : "border-linha text-texto-suave hover:text-texto"}`}>
          {i.rotulo}
        </Link>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------
// Vendas
// ---------------------------------------------------------------

function chaveDoAgrupamento(por: Agrupamento, dados: DadosAnalise): (p: PedidoAnalise, i: ItemAnalise) => { chave: string; nome: string } {
  const categoria = new Map(dados.produtos.map((p) => [p.id, p.categoria]));
  const variante = new Map(dados.variantes.map((v) => [v.id, v]));
  switch (por) {
    case "dia":
      return (p) => ({ chave: diaDaVenda(p), nome: formatarData(diaDaVenda(p)) });
    case "mes":
      return (p) => ({ chave: mesDoDia(diaDaVenda(p)), nome: maiuscula(nomeDoMes(mesDoDia(diaDaVenda(p)))) });
    case "produto":
      return (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao });
    case "categoria":
      return (_p, i) => {
        const c = (i.produto_id && categoria.get(i.produto_id)) || null;
        return { chave: c ?? "-", nome: c ?? "Sem categoria" };
      };
    case "tamanho":
      return (_p, i) => {
        const t = variante.get(i.variante_id)?.tamanho?.trim().toUpperCase() || null;
        return { chave: t ?? "-", nome: t ?? "Sem tamanho" };
      };
    case "cor":
      return (_p, i) => {
        const c = variante.get(i.variante_id)?.cor?.trim() || null;
        return { chave: c?.toLowerCase() ?? "-", nome: c ? c.charAt(0).toUpperCase() + c.slice(1) : "Sem cor" };
      };
    case "cliente":
      return (p) => ({ chave: p.cliente_id ?? "-", nome: p.cliente_id ? (dados.nomes.clientes[p.cliente_id] ?? "Cliente removida") : "Sem cliente" });
    case "forma":
      return (p) => ({ chave: p.forma_pagamento_id ?? "-", nome: p.forma_pagamento_id ? (dados.nomes.formas[p.forma_pagamento_id] ?? "Forma removida") : "Sem forma" });
    case "canal":
      return (p) => ({ chave: p.canal_id ?? "-", nome: p.canal_id ? (dados.nomes.canais[p.canal_id] ?? "Canal removido") : "Sem canal" });
  }
}

export function AbaVendas({ dados, de, ate, por, links, periodo }: { dados: DadosAnalise; de: string | null; ate: string; por: Agrupamento; links: { rotulo: string; href: string; ativo: boolean }[]; periodo: PeriodoRelatorio }) {
  const pedidos = doPeriodo(dados, de, ate);
  const r = resumirVendas(pedidos);
  let grupos = agruparVendas(pedidos, chaveDoAgrupamento(por, dados));
  if (por === "dia" || por === "mes") grupos = grupos.sort((a, b) => b.chave.localeCompare(a.chave));
  // Pedidos e peças por grupo de item (produto/categoria) contam o pedido em cada grupo: a soma pode passar do total.
  const porItem = por === "produto" || por === "categoria" || por === "tamanho" || por === "cor";
  const colunas: ColunaRelatorio<Grupo>[] = [
    { titulo: AGRUPAMENTOS.find((a) => a.valor === por)!.rotulo.replace("Por ", "").replace(/^./, (c) => c.toUpperCase()), tela: (g) => g.nome, csv: (g) => g.nome, classe: "max-w-64 truncate font-medium" },
    { titulo: "Pedidos", direita: true, tela: (g) => formatarNumero(g.pedidos), csv: (g) => g.pedidos, total: porItem ? undefined : { tela: formatarNumero(r.pedidos), csv: r.pedidos } },
    { titulo: "Peças", direita: true, tela: (g) => formatarNumero(g.pecas), csv: (g) => g.pecas, total: { tela: formatarNumero(r.pecas), csv: r.pecas } },
    { titulo: "Faturamento", tituloCsv: "Faturamento (R$)", direita: true, tela: (g) => formatarMoeda(g.receita), csv: (g) => reaisCsv(g.receita), total: { tela: formatarMoeda(r.receita), csv: reaisCsv(r.receita) } },
    { titulo: "Descontos", tituloCsv: "Descontos (R$)", direita: true, tela: (g) => formatarMoeda(g.descontos), csv: (g) => reaisCsv(g.descontos), total: { tela: formatarMoeda(r.descontos), csv: reaisCsv(r.descontos) } },
    { titulo: "Impostos e taxas", tituloCsv: "Impostos e taxas (R$)", direita: true, tela: (g) => formatarMoeda(g.impostos + g.taxas), csv: (g) => reaisCsv(g.impostos + g.taxas), total: { tela: formatarMoeda(r.impostos + r.taxas), csv: reaisCsv(r.impostos + r.taxas) } },
    { titulo: "Custo das peças", tituloCsv: "Custo das peças (R$)", direita: true, tela: (g) => formatarMoeda(g.cmv), csv: (g) => reaisCsv(g.cmv), total: { tela: formatarMoeda(r.cmv), csv: reaisCsv(r.cmv) } },
    { titulo: "Margem contrib.", tituloCsv: "Margem de contribuição (R$)", direita: true, tela: (g) => formatarMoeda(g.margemContribuicao), csv: (g) => reaisCsv(g.margemContribuicao), total: { tela: formatarMoeda(r.margemContribuicao), csv: reaisCsv(r.margemContribuicao) } },
    { titulo: "MC %", tituloCsv: "Margem de contribuição (%)", direita: true, tela: (g) => formatarPercentual(g.mcPercentual, 1), csv: (g) => pctCsv(g.mcPercentual), total: { tela: formatarPercentual(r.mcPercentual, 1), csv: pctCsv(r.mcPercentual) } },
    { titulo: "Resultado", tituloCsv: "Resultado após rateio (R$)", direita: true, tela: (g) => <span className={g.resultado < 0 ? "text-status-prejuizo" : ""}>{formatarMoeda(g.resultado)}</span>, csv: (g) => reaisCsv(g.resultado), total: { tela: formatarMoeda(r.resultado), csv: reaisCsv(r.resultado) } },
    { titulo: "% do fat.", tituloCsv: "Participação no faturamento (%)", direita: true, tela: (g) => formatarPercentual(r.receita > 0 ? g.receita / r.receita : null, 1), csv: (g) => pctCsv(r.receita > 0 ? g.receita / r.receita : null) },
  ];
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <CartaoKpi rotulo="Faturamento" tipo="realizado" valor={formatarMoeda(r.receita)} detalhe={rotuloPeriodo(periodo)} explicacao={<Explicacao titulo="Faturamento" texto={EXPLICACOES.faturamento} />} />
        <CartaoKpi rotulo="Margem de contribuição" tipo="realizado" valor={formatarMoeda(r.margemContribuicao)} detalhe={r.mcPercentual === null ? "sem vendas" : `${formatarPercentual(r.mcPercentual, 1)} do faturamento`} explicacao={<Explicacao titulo="Margem de contribuição" texto={EXPLICACOES.margemContribuicao} />} />
        <CartaoKpi rotulo="Resultado após rateio" tipo="realizado" valor={formatarMoeda(r.resultado)} detalhe="margem − parte das despesas fixas gravada em cada venda" destaque={r.resultado < 0 ? "alerta" : "normal"} />
        <CartaoKpi rotulo="Pedidos" tipo="realizado" valor={formatarNumero(r.pedidos)} detalhe={`${formatarNumero(r.pecas)} peça(s)`} />
        <CartaoKpi rotulo="Ticket médio" tipo="realizado" valor={formatarMoeda(r.ticketMedio)} detalhe={r.pecasPorPedido === null ? "—" : `${formatarNumero(r.pecasPorPedido, 1)} peça(s) por pedido`} explicacao={<Explicacao titulo="Ticket médio" texto={EXPLICACOES.ticketMedio} />} />
      </div>
      <Cartao>
        <CabecalhoCartao titulo="Vendas" descricao={porItem ? "Por item: um pedido com peças de produtos diferentes conta em cada produto. Desconto e taxas do pedido são repartidos pela receita de cada peça." : "Só pedidos concluídos. Cancelados ficam de fora."} />
        <Chips itens={links} />
        <TabelaRelatorio linhas={grupos} colunas={colunas} chave={(g) => g.chave} nomeArquivo={`vendas-${por}-${sufixoArquivo(de, ate)}`} vazio="Nenhuma venda concluída no período." />
      </Cartao>
    </>
  );
}

// ---------------------------------------------------------------
// Curva ABC
// ---------------------------------------------------------------

const COR_CLASSE: Record<ClasseABC, "ok" | "alerta" | "neutro"> = { A: "ok", B: "alerta", C: "neutro" };

export function AbaABC({ dados, de, ate, base, links, periodo }: { dados: DadosAnalise; de: string | null; ate: string; base: "faturamento" | "lucro"; links: { faturamento: string; lucro: string }; periodo: PeriodoRelatorio }) {
  const grupos = agruparVendas(doPeriodo(dados, de, ate), (_p, i) => ({ chave: i.produto_id ?? i.variante_id, nome: i.descricao }));
  const linhas = curvaABC(grupos, (g) => (base === "lucro" ? g.resultado : g.receita), (g) => g.nome);
  const resumo = resumoABC(linhas);
  type L = (typeof linhas)[number];
  const colunas: ColunaRelatorio<L>[] = [
    { titulo: "Classe", tela: (l) => <Etiqueta tom={COR_CLASSE[l.classe]}>{l.classe}</Etiqueta>, csv: (l) => l.classe },
    { titulo: "Produto", tela: (l) => l.item.nome, csv: (l) => l.item.nome, classe: "max-w-64 truncate font-medium" },
    { titulo: "Peças", direita: true, tela: (l) => formatarNumero(l.item.pecas), csv: (l) => l.item.pecas },
    { titulo: "Faturamento", tituloCsv: "Faturamento (R$)", direita: true, tela: (l) => formatarMoeda(l.item.receita), csv: (l) => reaisCsv(l.item.receita) },
    { titulo: "Resultado", tituloCsv: "Resultado após rateio (R$)", direita: true, tela: (l) => <span className={l.item.resultado < 0 ? "text-status-prejuizo" : ""}>{formatarMoeda(l.item.resultado)}</span>, csv: (l) => reaisCsv(l.item.resultado) },
    { titulo: "Participação", tituloCsv: "Participação (%)", direita: true, tela: (l) => formatarPercentual(l.participacao, 1), csv: (l) => pctCsv(l.participacao) },
    { titulo: "Acumulado", tituloCsv: "Acumulado (%)", direita: true, tela: (l) => formatarPercentual(l.acumulado, 1), csv: (l) => pctCsv(l.acumulado) },
  ];
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {(["A", "B", "C"] as const).map((c) => (
          <CartaoKpi
            key={c}
            rotulo={`Classe ${c}`}
            tipo="realizado"
            valor={`${resumo[c].itens} produto(s)`}
            detalhe={`${formatarPercentual(resumo[c].participacao, 1)} do ${base === "lucro" ? "lucro" : "faturamento"} · ${c === "A" ? "nunca deixe faltar" : c === "B" ? "acompanhe" : "revise preço e reposição"}`}
            explicacao={c === "A" ? <Explicacao titulo="Curva ABC" texto={EXPLICACOES.curvaABC} /> : undefined}
          />
        ))}
      </div>
      <Cartao>
        <CabecalhoCartao titulo={`Curva ABC por ${base === "lucro" ? "lucro" : "faturamento"}`} descricao={`Vendas concluídas · ${rotuloPeriodo(periodo)}. Até 80% acumulado é A, até 95% é B, o resto é C.${base === "lucro" ? " Produtos com lucro zero ou negativo ficam em C." : ""}`} />
        <Chips
          itens={[
            { rotulo: "Por faturamento", href: links.faturamento, ativo: base === "faturamento" },
            { rotulo: "Por lucro", href: links.lucro, ativo: base === "lucro" },
          ]}
        />
        <TabelaRelatorio linhas={linhas} colunas={colunas} chave={(l) => l.item.chave} nomeArquivo={`curva-abc-${base}-${sufixoArquivo(de, ate)}`} vazio="Nenhuma venda concluída no período." />
      </Cartao>
    </>
  );
}

// ---------------------------------------------------------------
// DRE mensal
// ---------------------------------------------------------------

interface LinhaDRE {
  chave: string;
  rotulo: string;
  /** Explicação curta embaixo do rótulo, em linguagem simples. */
  ajuda?: string;
  estimado?: boolean;
  destaque?: boolean;
  /** 1 = subitem (categoria de despesa), com recuo. */
  nivel?: 1;
  /** Linha informativa (regime de caixa): fica separada e não entra nas contas da DRE. */
  info?: boolean;
  valor: (d: DRE) => number | null;
  tipo: "moeda" | "pct" | "numero";
  /** Percentual do total: calculado a partir de outras linhas do total. */
  totalPct?: (t: { receita: number; mc: number; resultado: number }) => number | null;
}

/** Linhas de dedução aparecem negativas (sem "−R$ 0,00" quando é zero). */
const neg = (v: number) => (v === 0 ? 0 : -v);

function linhasDRE(categorias: string[], detalhe: boolean, pagoNoMes: Record<string, number> | null): LinhaDRE[] {
  return [
    { chave: "pedidos", rotulo: "Vendas", tipo: "numero", valor: (d) => d.vendas.pedidos },
    { chave: "bruta", rotulo: "Receita bruta", ajuda: "preço de etiqueta × peças", tipo: "moeda", valor: (d) => d.vendas.receitaBruta },
    { chave: "desc", rotulo: "(−) Descontos", tipo: "moeda", valor: (d) => neg(d.vendas.descontos) },
    { chave: "dev", rotulo: "(−) Devoluções e trocas", tipo: "moeda", valor: (d) => neg(d.vendas.devolucoes) },
    { chave: "receita", rotulo: "= Quanto entrou", ajuda: "receita de vendas", tipo: "moeda", destaque: true, valor: (d) => d.vendas.receita },
    { chave: "imp", rotulo: "(−) Impostos", tipo: "moeda", valor: (d) => neg(d.vendas.impostos) },
    { chave: "tax", rotulo: "(−) Taxas de cartão e canais", tipo: "moeda", valor: (d) => neg(d.vendas.taxas) },
    { chave: "cmv", rotulo: "(−) Quanto custaram as peças vendidas", ajuda: "custo gravado em cada venda", tipo: "moeda", valor: (d) => neg(d.vendas.cmv) },
    { chave: "mc", rotulo: "= Quanto sobra das vendas", ajuda: "margem de contribuição", tipo: "moeda", destaque: true, valor: (d) => d.vendas.margemContribuicao },
    { chave: "mcp", rotulo: "Sobra das vendas %", tipo: "pct", valor: (d) => d.vendas.mcPercentual, totalPct: (t) => (t.receita > 0 ? t.mc / t.receita : null) },
    { chave: "desp", rotulo: "(−) Quanto a loja gastou", ajuda: "despesas do mês, por competência", estimado: true, tipo: "moeda", valor: (d) => neg(d.despesas.total) },
    ...(detalhe
      ? categorias.map<LinhaDRE>((c) => ({ chave: `cat:${c}`, rotulo: c, nivel: 1, estimado: true, tipo: "moeda", valor: (d) => neg(d.despesas.porCategoria.find((x) => x.categoria === c)?.centavos ?? 0) }))
      : []),
    { chave: "res", rotulo: "= Quanto sobrou", ajuda: "resultado do mês", estimado: true, tipo: "moeda", destaque: true, valor: (d) => d.resultado },
    { chave: "resp", rotulo: "Resultado %", estimado: true, tipo: "pct", valor: (d) => d.resultadoPercentual, totalPct: (t) => (t.receita > 0 ? t.resultado / t.receita : null) },
    ...(pagoNoMes
      ? [{ chave: "caixa", rotulo: "Contas pagas no mês", ajuda: "caixa: pelo dia do pagamento", info: true, tipo: "moeda", valor: (d: DRE) => pagoNoMes[d.mes] ?? 0 } satisfies LinhaDRE]
      : []),
  ];
}

function Comparacao({ atual, anterior }: { atual: number; anterior: number | null }) {
  if (anterior === null) return null;
  const d = atual - anterior;
  if (d === 0) return <span className="text-xs text-texto-suave">igual ao mês anterior</span>;
  return (
    <span className="text-xs text-texto-suave">
      <span className={`font-semibold ${d > 0 ? "text-status-dentro" : "text-status-prejuizo"}`}>
        {d > 0 ? "+" : "−"}
        {formatarMoeda(Math.abs(d))}
      </span>{" "}
      vs. mês anterior
    </span>
  );
}

/** O mês em linguagem simples, de cima para baixo, com o caminho até os lançamentos. */
function ResumoDRE({ d, anterior, pago, ehMesAtual }: { d: DRE; anterior: DRE | null; pago: number | null; ehMesAtual: boolean }) {
  const v = d.vendas;
  const passos: { rotulo: string; valor: number; texto: string; href?: string; tom?: "menos" | "total" }[] = [
    {
      rotulo: "Quanto entrou",
      valor: v.receita,
      texto: `${formatarNumero(v.pedidos)} venda(s)${v.descontos > 0 ? `, já com ${formatarMoeda(v.descontos)} de desconto` : ""}${v.devolucoes > 0 ? ` e ${formatarMoeda(v.devolucoes)} de devoluções` : ""}`,
      href: ehMesAtual ? "/pdv/pedidos?periodo=mes&status=concluido" : undefined,
    },
    { rotulo: "Impostos e taxas", valor: v.impostos + v.taxas, texto: "imposto, maquininha, canais e comissões", tom: "menos" },
    { rotulo: "Quanto custaram as peças vendidas", valor: v.cmv, texto: "o que você pagou ao fornecedor pelas peças que saíram", tom: "menos", href: ehMesAtual ? "/relatorios?aba=vendas&periodo=mes&por=produto" : undefined },
    { rotulo: "Quanto a loja gastou", valor: d.despesas.total, texto: "aluguel, contas e demais despesas do mês (cadastro)", tom: "menos", href: `/despesas?mes=${d.mes}` },
  ];
  return (
    <Cartao className="mb-4">
      <CabecalhoCartao titulo={`Resumo de ${nomeDoMes(d.mes)}`} descricao={ehMesAtual ? "Mês em andamento: vendas até hoje, despesas do mês inteiro." : undefined} />
      <div className="grid grid-cols-1 gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ol className="space-y-2.5">
          {passos.map((x) => {
            const conteudo = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-texto">
                    {x.tom === "menos" ? "− " : ""}
                    {x.rotulo}
                  </span>
                  <span className="block text-xs text-texto-suave">{x.texto}</span>
                </span>
                <span className={`numeros shrink-0 font-serif text-lg font-semibold ${x.tom === "menos" ? "text-texto-suave" : "text-marrom"}`}>{formatarMoeda(x.valor)}</span>
                {x.href && <ChevronRight size={16} className="shrink-0 text-texto-suave" aria-hidden />}
              </>
            );
            return (
              <li key={x.rotulo}>
                {x.href ? (
                  <Link href={x.href} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-calculado">
                    {conteudo}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 py-1.5">{conteudo}</div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-creme/60 p-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-texto-suave">
              Quanto sobrou <Selo tipo="estimado" />
            </p>
            <p className={`numeros font-serif text-3xl font-semibold ${d.resultado < 0 ? "text-status-prejuizo" : "text-marrom"}`}>{formatarMoeda(d.resultado)}</p>
            <p className="text-sm text-texto">{d.resultado > 0 ? "de lucro no mês" : d.resultado < 0 ? "de prejuízo no mês" : "nem lucro nem prejuízo"}</p>
            <Comparacao atual={d.resultado} anterior={anterior && anterior.vendas.pedidos > 0 ? anterior.resultado : null} />
          </div>
          {pago !== null && (
            <p className="border-t border-linha pt-3 text-xs text-texto-suave">
              <span className="font-semibold text-texto">No caixa:</span> você pagou {formatarMoeda(pago)} em contas neste mês. A DRE usa a competência (o mês a que a despesa pertence), por isso os valores podem ser diferentes.
            </p>
          )}
        </div>
      </div>
    </Cartao>
  );
}

export function AbaDRE({ dados, hoje, pagoNoMes, detalhe, linkDetalhe }: { dados: DadosAnalise; hoje: string; pagoNoMes: Record<string, number> | null; detalhe: boolean; linkDetalhe: string }) {
  const todos = ultimosMeses(hoje.slice(0, 7), 12).map((m) => montarDRE(dados.pedidos, dados.despesas, m));
  // Começa no primeiro mês com venda registrada: antes disso a DRE mostraria só despesas, sem as vendas da loja.
  const primeiro = todos.findIndex((d) => d.vendas.pedidos > 0);
  const dres = primeiro === -1 ? [] : todos.slice(primeiro);
  const categorias = [...new Set(dres.flatMap((d) => d.despesas.porCategoria.map((c) => c.categoria)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const linhas = linhasDRE(categorias, detalhe, pagoNoMes);
  const total = (l: LinhaDRE) => dres.reduce((t, d) => t + (l.valor(d) ?? 0), 0);
  const tot = { receita: dres.reduce((t, d) => t + d.vendas.receita, 0), mc: dres.reduce((t, d) => t + d.vendas.margemContribuicao, 0), resultado: dres.reduce((t, d) => t + d.resultado, 0) };
  const fmt = (l: LinhaDRE, v: number | null) => (l.tipo === "moeda" ? formatarMoeda(v) : l.tipo === "pct" ? formatarPercentual(v, 1) : formatarNumero(v));
  const csv = (l: LinhaDRE, v: number | null) => (l.tipo === "moeda" ? reaisCsv(v) : l.tipo === "pct" ? pctCsv(v) : v);
  const separador = (l: LinhaDRE) => (l.info ? "border-t-2 border-linha pt-3 text-texto-suave" : "");
  const colunas: ColunaRelatorio<LinhaDRE>[] = [
    {
      titulo: "Linha",
      tela: (l) => (
        <span className={`block min-w-48 ${l.nivel ? "pl-5 text-texto-suave" : ""} ${l.destaque ? "font-semibold text-marrom" : ""} ${separador(l)}`}>
          {l.chave === "desp" && categorias.length > 0 ? (
            <Link href={linkDetalhe} className="inline-flex items-center gap-1 underline-offset-4 hover:underline" aria-expanded={detalhe}>
              <ChevronRight size={14} className={`transition-transform ${detalhe ? "rotate-90" : ""}`} aria-hidden />
              {l.rotulo}
            </Link>
          ) : (
            l.rotulo
          )}
          {l.ajuda && <span className="block text-[0.7rem] font-normal text-texto-suave">{l.ajuda}</span>}
        </span>
      ),
      csv: (l) => `${l.nivel ? "   " : ""}${l.rotulo}${l.estimado ? " (estimado)" : ""}`,
      classe: "sticky left-0 z-10 bg-papel",
    },
    ...dres.map<ColunaRelatorio<LinhaDRE>>((d) => ({
      titulo: `${maiuscula(nomeDoMes(d.mes, true))}${d.mes === hoje.slice(0, 7) ? "*" : ""}`,
      tituloCsv: `${nomeDoMes(d.mes)}${d.mes === hoje.slice(0, 7) ? " (em andamento)" : ""}`,
      direita: true,
      tela: (l) => {
        const v = l.valor(d);
        return <span className={`block ${l.destaque ? "font-semibold" : ""} ${l.nivel ? "text-texto-suave" : ""} ${v !== null && v < 0 && l.destaque ? "text-status-prejuizo" : ""} ${separador(l)}`}>{fmt(l, v)}</span>;
      },
      csv: (l) => csv(l, l.valor(d)),
    })),
    {
      titulo: dres.length > 1 ? `Total (${dres.length} meses)` : "Total",
      direita: true,
      tela: (l) => {
        const v = l.totalPct ? l.totalPct(tot) : total(l);
        return <span className={`block font-semibold ${separador(l)}`}>{fmt(l, v)}</span>;
      },
      csv: (l) => csv(l, l.totalPct ? l.totalPct(tot) : total(l)),
    },
  ];
  const atual = dres[dres.length - 1] ?? null;
  const anterior = dres.length > 1 ? dres[dres.length - 2]! : null;
  return (
    <>
      {atual && <ResumoDRE d={atual} anterior={anterior} pago={pagoNoMes ? (pagoNoMes[atual.mes] ?? 0) : null} ehMesAtual={atual.mes === hoje.slice(0, 7)} />}
      <Cartao>
        <CabecalhoCartao
          titulo="DRE mês a mês"
          descricao={
            <span className="flex flex-wrap items-center gap-1.5">
              Vendas com os valores gravados em cada venda. Despesas do cadastro de hoje (fixas convertidas para mês, únicas no mês da data) <Selo tipo="estimado" /> Por competência: cada venda e cada despesa contam no mês a que pertencem.
              {categorias.length > 0 && <> Toque em “Quanto a loja gastou” para {detalhe ? "esconder" : "ver"} as categorias.</>} * Mês em andamento.
            </span>
          }
        />
        <TabelaRelatorio linhas={dres.length ? linhas : []} colunas={colunas} chave={(l) => l.chave} nomeArquivo={`dre-mensal-${hoje}`} vazio="Nenhuma venda registrada nos últimos 12 meses." />
      </Cartao>
    </>
  );
}

// ---------------------------------------------------------------
// Giro de estoque
// ---------------------------------------------------------------

export function AbaGiro({ dados, de, hoje, dias }: { dados: DadosAnalise; de: string; hoje: string; dias: number }) {
  const vendidas = agruparVendas(noPeriodo(dados.pedidos, de, hoje), (_p, i) => (i.produto_id ? { chave: i.produto_id, nome: i.descricao } : null));
  const pecas = new Map(vendidas.map((g) => [g.chave, g.pecas]));
  const linhas = analisarGiro({
    produtos: dados.produtos.filter((p) => p.ativo),
    movimentos: dados.movimentos,
    vendas: new Map(dados.produtos.map((p) => [p.id, { pecas: pecas.get(p.id) ?? 0, ultimaVenda: dados.ultimaVenda[p.id] ?? null }])),
    de,
    hoje,
  })
    .filter((l) => l.saldo > 0 || l.vendidas > 0)
    .sort((a, b) => Number(b.parada) - Number(a.parada) || b.valorParadoCentavos - a.valorParadoCentavos || (b.diasParado ?? -1) - (a.diasParado ?? -1));
  const valorEstoque = linhas.reduce((t, l) => t + (l.custoCentavos ?? 0) * l.saldo, 0);
  const paradas = linhas.filter((l) => l.parada);
  const valorParado = paradas.reduce((t, l) => t + l.valorParadoCentavos, 0);
  const vendidasTotal = linhas.reduce((t, l) => t + l.vendidas, 0);
  const estoqueTotal = linhas.reduce((t, l) => t + l.saldo, 0);
  const semCusto = linhas.filter((l) => l.saldo > 0 && l.custoCentavos === null).length;
  const produto = new Map(dados.produtos.map((p) => [p.id, p]));
  const promocao = (l: LinhaGiro) => (l.parada ? descontoSemPrejuizo(produto.get(l.id)?.precoCentavos ?? null, produto.get(l.id)?.precoMinimoCentavos ?? null) : null);
  const colunas: ColunaRelatorio<LinhaGiro>[] = [
    { titulo: "Produto", tela: (l) => l.nome, csv: (l) => l.nome, classe: "max-w-56 truncate font-medium" },
    { titulo: "SKU", tela: (l) => <span className="text-texto-suave">{l.sku}</span>, csv: (l) => l.sku },
    { titulo: "Categoria", tela: (l) => l.categoria ?? "—", csv: (l) => l.categoria },
    { titulo: "Estoque", direita: true, tela: (l) => formatarNumero(l.saldo), csv: (l) => l.saldo, total: { tela: formatarNumero(estoqueTotal), csv: estoqueTotal } },
    { titulo: "Vendidas", direita: true, tela: (l) => formatarNumero(l.vendidas), csv: (l) => l.vendidas, total: { tela: formatarNumero(vendidasTotal), csv: vendidasTotal } },
    { titulo: "Giro", direita: true, tela: (l) => (l.giro === null ? "—" : `${formatarNumero(l.giro, 2)}×`), csv: (l) => (l.giro === null ? null : Number(l.giro.toFixed(4))) },
    { titulo: "Cobertura", tituloCsv: "Cobertura (dias)", direita: true, tela: (l) => (l.coberturaDias === null ? (l.saldo > 0 ? "sem venda" : "—") : `${formatarNumero(l.coberturaDias)} dias`), csv: (l) => (l.coberturaDias === null ? null : Math.round(l.coberturaDias)) },
    { titulo: "Sem vender há", tituloCsv: "Dias sem vender", direita: true, tela: (l) => (l.diasParado === null ? "—" : `${formatarNumero(l.diasParado)} dias`), csv: (l) => l.diasParado },
    { titulo: "Estoque a custo", tituloCsv: "Estoque a custo (R$)", direita: true, tela: (l) => (l.custoCentavos === null ? "sem custo" : formatarMoeda(l.custoCentavos * l.saldo)), csv: (l) => (l.custoCentavos === null ? null : reaisCsv(l.custoCentavos * l.saldo)), total: { tela: formatarMoeda(valorEstoque), csv: reaisCsv(valorEstoque) } },
    {
      titulo: "Promoção sem prejuízo",
      tituloCsv: "Desconto máximo sem prejuízo (%)",
      direita: true,
      tela: (l) => {
        const d = promocao(l);
        return d ? <span title={`Preço mínimo: lucro zero`}>até {formatarPercentual(d.percentual, 0)} · {formatarMoeda(d.precoCentavos)}</span> : <span className="text-texto-suave">—</span>;
      },
      csv: (l) => pctCsv(promocao(l)?.percentual ?? null),
    },
    { titulo: "Situação", tela: (l) => (l.parada ? <Etiqueta tom="alerta">Parada</Etiqueta> : l.saldo === 0 ? <Etiqueta tom="erro">Sem estoque</Etiqueta> : <Etiqueta tom="ok">Girando</Etiqueta>), csv: (l) => (l.parada ? "Parada" : l.saldo === 0 ? "Sem estoque" : "Girando") },
  ];
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CartaoKpi rotulo="Estoque a custo" tipo="estimado" valor={formatarMoeda(valorEstoque)} detalhe={`${formatarNumero(estoqueTotal)} peça(s)${semCusto ? ` · ${semCusto} produto(s) sem custo` : ""}`} />
        <CartaoKpi rotulo={`Vendidas em ${dias} dias`} tipo="realizado" valor={formatarNumero(vendidasTotal)} detalhe={estoqueTotal > 0 && vendidasTotal > 0 ? `cobertura geral de ${formatarNumero(estoqueTotal / (vendidasTotal / dias))} dias` : "—"} explicacao={<Explicacao titulo="Giro e cobertura" texto={EXPLICACOES.giro} />} />
        <CartaoKpi rotulo="Peças paradas" valor={formatarNumero(paradas.length)} detalhe={`produtos com estoque e sem venda há ${DIAS_PARADA_PADRAO} dias ou mais`} destaque={paradas.length ? "alerta" : "normal"} />
        <CartaoKpi rotulo="Dinheiro parado" tipo="estimado" valor={formatarMoeda(valorParado)} detalhe="custo das peças paradas" destaque={valorParado > 0 ? "alerta" : "normal"} />
      </div>
      <Cartao>
        <CabecalhoCartao titulo="Giro de estoque" descricao={`Produtos ativos com estoque ou venda nos últimos ${dias} dias. Paradas primeiro, pelo dinheiro parado.`} />
        <TabelaRelatorio linhas={linhas} colunas={colunas} chave={(l) => l.id} nomeArquivo={`giro-estoque-${dias}d-${hoje}`} vazio="Nenhum produto com estoque ou venda no período." />
      </Cartao>
    </>
  );
}
