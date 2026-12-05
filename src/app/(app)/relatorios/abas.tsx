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
  const porItem = por === "produto" || por === "categoria";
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
  estimado?: boolean;
  destaque?: boolean;
  valor: (d: DRE) => number | null;
  tipo: "moeda" | "pct" | "numero";
  /** Percentual do total: calculado a partir de outras linhas do total. */
  totalPct?: (t: { receita: number; mc: number; resultado: number }) => number | null;
}

/** Linhas de dedução aparecem negativas (sem "−R$ 0,00" quando é zero). */
const neg = (v: number) => (v === 0 ? 0 : -v);

const LINHAS_DRE: LinhaDRE[] = [
  { chave: "pedidos", rotulo: "Pedidos", tipo: "numero", valor: (d) => d.vendas.pedidos },
  { chave: "bruta", rotulo: "Receita bruta (preço de tabela)", tipo: "moeda", valor: (d) => d.vendas.receitaBruta },
  { chave: "desc", rotulo: "(−) Descontos", tipo: "moeda", valor: (d) => neg(d.vendas.descontos) },
  { chave: "receita", rotulo: "= Receita de vendas", tipo: "moeda", destaque: true, valor: (d) => d.vendas.receita },
  { chave: "imp", rotulo: "(−) Impostos", tipo: "moeda", valor: (d) => neg(d.vendas.impostos) },
  { chave: "tax", rotulo: "(−) Taxas (pagamento, canal, comissão)", tipo: "moeda", valor: (d) => neg(d.vendas.taxas) },
  { chave: "cmv", rotulo: "(−) Custo das peças vendidas", tipo: "moeda", valor: (d) => neg(d.vendas.cmv) },
  { chave: "mc", rotulo: "= Margem de contribuição", tipo: "moeda", destaque: true, valor: (d) => d.vendas.margemContribuicao },
  { chave: "mcp", rotulo: "Margem de contribuição %", tipo: "pct", valor: (d) => d.vendas.mcPercentual, totalPct: (t) => (t.receita > 0 ? t.mc / t.receita : null) },
  { chave: "fix", rotulo: "(−) Despesas fixas", estimado: true, tipo: "moeda", valor: (d) => neg(d.despesas.fixas) },
  { chave: "out", rotulo: "(−) Outras despesas do mês", estimado: true, tipo: "moeda", valor: (d) => neg(d.despesas.outras) },
  { chave: "res", rotulo: "= Resultado do mês", estimado: true, tipo: "moeda", destaque: true, valor: (d) => d.resultado },
  { chave: "resp", rotulo: "Resultado %", estimado: true, tipo: "pct", valor: (d) => d.resultadoPercentual, totalPct: (t) => (t.receita > 0 ? t.resultado / t.receita : null) },
];

export function AbaDRE({ dados, hoje }: { dados: DadosAnalise; hoje: string }) {
  const todos = ultimosMeses(hoje.slice(0, 7), 12).map((m) => montarDRE(dados.pedidos, dados.despesas, m));
  // Começa no primeiro mês com venda registrada: antes disso a DRE mostraria só despesas, sem as vendas da loja.
  const primeiro = todos.findIndex((d) => d.vendas.pedidos > 0);
  const dres = primeiro === -1 ? [] : todos.slice(primeiro);
  const total = (l: LinhaDRE) => dres.reduce((t, d) => t + (l.valor(d) ?? 0), 0);
  const tot = { receita: dres.reduce((t, d) => t + d.vendas.receita, 0), mc: dres.reduce((t, d) => t + d.vendas.margemContribuicao, 0), resultado: dres.reduce((t, d) => t + d.resultado, 0) };
  const fmt = (l: LinhaDRE, v: number | null) => (l.tipo === "moeda" ? formatarMoeda(v) : l.tipo === "pct" ? formatarPercentual(v, 1) : formatarNumero(v));
  const csv = (l: LinhaDRE, v: number | null) => (l.tipo === "moeda" ? reaisCsv(v) : l.tipo === "pct" ? pctCsv(v) : v);
  const colunas: ColunaRelatorio<LinhaDRE>[] = [
    {
      titulo: "Linha",
      tela: (l) => (
        <span className={`flex items-center gap-1.5 whitespace-nowrap ${l.destaque ? "font-semibold text-marrom" : ""}`}>
          {l.rotulo} {l.estimado && l.chave === "fix" && <Selo tipo="estimado" />}
        </span>
      ),
      csv: (l) => `${l.rotulo}${l.estimado ? " (estimado)" : ""}`,
      classe: "sticky left-0 z-10 bg-papel",
    },
    ...dres.map<ColunaRelatorio<LinhaDRE>>((d) => ({
      titulo: `${maiuscula(nomeDoMes(d.mes, true))}${d.mes === hoje.slice(0, 7) ? "*" : ""}`,
      tituloCsv: `${nomeDoMes(d.mes)}${d.mes === hoje.slice(0, 7) ? " (em andamento)" : ""}`,
      direita: true,
      tela: (l) => {
        const v = l.valor(d);
        return <span className={`${l.destaque ? "font-semibold" : ""} ${v !== null && v < 0 && l.destaque ? "text-status-prejuizo" : ""}`}>{fmt(l, v)}</span>;
      },
      csv: (l) => csv(l, l.valor(d)),
    })),
    {
      titulo: dres.length > 1 ? `Total (${dres.length} meses)` : "Total",
      direita: true,
      tela: (l) => {
        const v = l.totalPct ? l.totalPct(tot) : total(l);
        return <span className="font-semibold">{fmt(l, v)}</span>;
      },
      csv: (l) => csv(l, l.totalPct ? l.totalPct(tot) : total(l)),
    },
  ];
  return (
    <Cartao>
      <CabecalhoCartao
        titulo="DRE mensal"
        descricao={
          <span className="flex flex-wrap items-center gap-1.5">
            Vendas: valores gravados em cada venda <Selo tipo="realizado" /> Despesas: cadastro de hoje (fixas convertidas para mês e únicas no mês da data) <Selo tipo="estimado" /> Começa no primeiro mês com venda registrada nos últimos 12 meses. * Mês em andamento: as vendas são até hoje e as despesas, do mês inteiro.
          </span>
        }
      />
      <TabelaRelatorio linhas={dres.length ? LINHAS_DRE : []} colunas={colunas} chave={(l) => l.chave} nomeArquivo={`dre-mensal-${hoje}`} vazio="Nenhuma venda registrada nos últimos 12 meses." />
    </Cartao>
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
