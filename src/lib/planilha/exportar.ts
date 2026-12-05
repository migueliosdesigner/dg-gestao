/**
 * Exportação para a planilha Excel no mesmo formato da original (docs/PLANILHA.md).
 * Puro: recebe os dados já carregados e devolve um WorkBook do SheetJS.
 * Mesmas abas, mesmos títulos (linha 1), cabeçalhos na linha 3 e dados a partir da linha 4.
 */
import * as XLSX from "xlsx";
import { situacaoEstoque } from "@/lib/estoque/situacao";
import { nomeDoMes } from "@/lib/relatorios/periodo";
import type { AnalisePlanilha } from "./analise";

export interface ProdutoExportado {
  sku: string;
  nome: string;
  categoria: string | null;
  fornecedor: string | null;
  custoCompraCentavos: number | null;
  freteCentavos: number;
  outrosCentavos: number; // embalagem + outros custos
  rateioPorPecaCentavos: number | null;
  custoBaseCentavos: number | null;
  margemDesejada: number | null;
  sugeridoCentavos: number | null;
  praticadoCentavos: number | null;
  margemLucro: number | null;
  status: string;
  lucroCentavos: number | null;
  markupPercentual: number | null;
  margemContribuicao: number | null;
}

export interface VarianteExportada {
  variante_id: string;
  sku: string;
  produto: string;
  categoria: string | null;
  minimo: number;
  custoCentavos: number | null;
}

export interface MovimentoExportado {
  variante_id: string;
  data: string;
  tipo: "entrada" | "saida" | "ajuste" | "devolucao";
  quantidade: number;
  custoUnitarioCentavos: number | null;
  documento: string | null;
  observacao: string | null;
  pedido_id: string | null;
}

export interface ItemVendaExportado {
  data: string;
  numero: number;
  cliente: string | null;
  sku: string;
  produto: string;
  quantidade: number;
  precoCentavos: number;
  /** Desconto da linha já com a parte do desconto do pedido. */
  descontoCentavos: number;
  modalidade: string | null;
  canal: string | null;
}

export interface CadastroExportado {
  codigo: string | null;
  nome: string;
  fantasia?: string | null;
  documento: string | null;
  contato?: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  prazoDias?: number | null;
  criadoEm?: string | null;
  ativo: boolean;
  observacoes?: string | null;
}

export interface DadosExportacao {
  geradoEm: Date;
  nomeLoja: string;
  custosFixos: { mensalCentavos: number; pecasPrevistas: number | null };
  taxas: { imposto: number; cartao: number; comissao: number };
  produtos: ProdutoExportado[];
  variantes: VarianteExportada[];
  movimentos: MovimentoExportado[];
  vendas: ItemVendaExportado[];
  fornecedores: CadastroExportado[];
  clientes: CadastroExportado[];
  /** Abas de análise (Painel de Vendas, DRE, Dashboard Executivo, Curva ABC, Metas, Giro Estoque, Alertas). */
  analise?: AnalisePlanilha;
}

const MOEDA = '"R$" #,##0.00';
const PCT = "0.00%";
const DATA = "dd/mm/yyyy";
const reais = (c: number | null | undefined) => (c === null || c === undefined ? null : c / 100);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

type Celula = string | number | boolean | Date | null | { f?: string; v: number | string; z?: string };

/** Data no fuso de São Paulo, como data "pura" do Excel (sem hora deslocada). */
export function dataExcel(iso: string): Date {
  const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso)).split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d));
}

/** WEEKNUM(data; 2) do Excel: semanas começando na segunda, semana 1 contém 1º de janeiro. */
export function semanaExcel(d: Date): number {
  const inicio = Date.UTC(d.getUTCFullYear(), 0, 1);
  const diaSemana1Jan = (new Date(inicio).getUTCDay() + 6) % 7; // 0 = segunda
  const dias = Math.floor((d.getTime() - inicio) / 86400000);
  return Math.floor((dias + diaSemana1Jan) / 7) + 1;
}

/** Saldo por variante com as regras da aba Estoque: entradas − saídas (ajustes entram no lado do sinal). */
export function agregarEstoque(variantes: readonly VarianteExportada[], movimentos: readonly MovimentoExportado[]) {
  const soma = new Map<string, { entradas: number; saidas: number }>();
  for (const m of movimentos) {
    const a = soma.get(m.variante_id) ?? { entradas: 0, saidas: 0 };
    if (m.quantidade > 0) a.entradas += m.quantidade;
    else a.saidas += -m.quantidade;
    soma.set(m.variante_id, a);
  }
  return variantes.map((v) => {
    const s = soma.get(v.variante_id) ?? { entradas: 0, saidas: 0 };
    const saldo = s.entradas - s.saidas;
    const sit = situacaoEstoque(saldo, v.minimo);
    return {
      ...v,
      entradas: s.entradas,
      saidas: s.saidas,
      saldo,
      situacao: sit === "sem_estoque" ? "SEM ESTOQUE" : sit === "repor" ? "REPOR" : "OK",
      valorCentavos: Math.max(0, saldo) * (v.custoCentavos ?? 0),
    };
  });
}

/** Movimentos manuais para a aba Mov. Estoque (vendas e seus cancelamentos ficam na aba Vendas, como na planilha). */
export function movimentosManuais(movimentos: readonly MovimentoExportado[]) {
  return movimentos
    .filter((m) => m.pedido_id === null)
    .map((m) => {
      const entrada = m.quantidade > 0;
      const tipo = m.tipo === "ajuste" ? (entrada ? "Entrada" : "Saída") : entrada ? "Entrada" : "Saída";
      const obs = [m.tipo === "ajuste" ? "Ajuste de contagem" : m.tipo === "devolucao" ? "Devolução" : null, m.observacao].filter(Boolean).join(" · ");
      return { ...m, tipoPlanilha: tipo, quantidadePlanilha: Math.abs(m.quantidade), observacaoPlanilha: obs || null };
    })
    .sort((a, b) => a.data.localeCompare(b.data));
}

/** Reparte o desconto do pedido entre as linhas, proporcional ao valor de cada uma; a sobra de arredondamento vai na última. */
export function repartirDesconto(linhas: readonly { valorCentavos: number }[], descontoCentavos: number): number[] {
  const total = linhas.reduce((t, l) => t + l.valorCentavos, 0);
  if (descontoCentavos <= 0 || total <= 0) return linhas.map(() => 0);
  const partes = linhas.map((l) => Math.floor((descontoCentavos * l.valorCentavos) / total));
  partes[partes.length - 1]! += descontoCentavos - partes.reduce((t, p) => t + p, 0);
  return partes;
}

function aba(titulo: string, cabecalho: string[], linhas: Celula[][], formatos: Record<number, string>, larguras: number[], extraLinha2?: Celula[]): XLSX.WorkSheet {
  const aoa: Celula[][] = [[titulo], extraLinha2 ?? [], cabecalho, ...linhas];
  const ws: XLSX.WorkSheet = {};
  let maxCol = cabecalho.length - 1;
  aoa.forEach((linha, r) => {
    linha.forEach((valor, c) => {
      if (valor === null || valor === undefined || valor === "") return;
      maxCol = Math.max(maxCol, c);
      const ref = XLSX.utils.encode_cell({ r, c });
      let cel: XLSX.CellObject;
      if (typeof valor === "object" && !(valor instanceof Date)) {
        cel = { t: typeof valor.v === "number" ? "n" : "s", v: valor.v };
        if (valor.f) cel.f = valor.f;
        if (valor.z) cel.z = valor.z;
      }
      else if (valor instanceof Date) cel = { t: "d", v: valor, z: DATA };
      else if (typeof valor === "number") cel = { t: "n", v: valor };
      else if (typeof valor === "boolean") cel = { t: "b", v: valor };
      else cel = { t: "s", v: valor };
      if (r >= 3 && formatos[c] && !cel.z) cel.z = formatos[c];
      ws[ref] = cel;
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(aoa.length - 1, 3), c: maxCol } });
  ws["!cols"] = larguras.map((wch) => ({ wch }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: Math.max(aoa.length - 1, 3), c: cabecalho.length - 1 } }) };
  return ws;
}

/** Aba livre (painéis): sem filtro, cada célula com seu formato. Linha 1 = título. */
function quadro(aoa: Celula[][], larguras: number[]): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxCol = 0;
  aoa.forEach((linha, r) => {
    linha.forEach((valor, c) => {
      if (valor === null || valor === undefined || valor === "") return;
      maxCol = Math.max(maxCol, c);
      const ref = XLSX.utils.encode_cell({ r, c });
      if (typeof valor === "object" && !(valor instanceof Date)) {
        const cel: XLSX.CellObject = { t: typeof valor.v === "number" ? "n" : "s", v: valor.v };
        if (valor.f) cel.f = valor.f;
        if (valor.z) cel.z = valor.z;
        ws[ref] = cel;
      } else if (valor instanceof Date) ws[ref] = { t: "d", v: valor, z: DATA };
      else if (typeof valor === "number") ws[ref] = { t: "n", v: valor };
      else if (typeof valor === "boolean") ws[ref] = { t: "b", v: valor };
      else ws[ref] = { t: "s", v: valor };
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(aoa.length - 1, 0), c: maxCol } });
  ws["!cols"] = larguras.map((wch) => ({ wch }));
  return ws;
}

/** Centavos → célula em reais com formato de moeda (vazia se não houver valor). */
const moeda = (c: number | null | undefined): Celula => (c === null || c === undefined ? null : { v: c / 100, z: MOEDA });
/** Fração → célula em % (vazia se não houver valor). */
const pct = (x: number | null | undefined): Celula => (x === null || x === undefined || !Number.isFinite(x) ? null : { v: x, z: PCT });
const diaBR = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
const dataDoDia = (dia: string) => new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10)));

/** Compras de mercadoria por mês ("AAAA-MM"): entradas manuais de estoque × custo unitário informado. */
export function comprasPorMes(movimentos: readonly MovimentoExportado[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const m of movimentos) {
    if (m.pedido_id !== null || m.tipo !== "entrada" || m.quantidade <= 0 || m.custoUnitarioCentavos === null) continue;
    const mes = dataExcel(m.data).toISOString().slice(0, 7);
    mapa.set(mes, (mapa.get(mes) ?? 0) + m.quantidade * m.custoUnitarioCentavos);
  }
  return mapa;
}

/** Total vendido por modalidade (aba Vendas): todos os tempos e só o mês `mes`. */
export function vendasPorModalidade(vendas: readonly ItemVendaExportado[], mes: string) {
  const mapa = new Map<string, { total: number; mes: number }>();
  for (const v of vendas) {
    const nome = v.modalidade ?? "Sem forma";
    const valor = v.quantidade * v.precoCentavos - v.descontoCentavos;
    const a = mapa.get(nome) ?? { total: 0, mes: 0 };
    a.total += valor;
    if (dataExcel(v.data).toISOString().slice(0, 7) === mes) a.mes += valor;
    mapa.set(nome, a);
  }
  return [...mapa.entries()].map(([nome, a]) => ({ nome, ...a })).sort((x, y) => y.total - x.total || x.nome.localeCompare(y.nome, "pt-BR"));
}

function abasDeAnalise(wb: XLSX.WorkBook, d: DadosExportacao, a: AnalisePlanilha, valorEstoqueCentavos: number) {
  const p = a.painel;
  const mesAtual = nomeDoMes(a.mes);
  const parcial = `${mesAtual} (até ${diaBR(a.hoje)})`;
  const nota = `Valores calculados pelo sistema em ${diaBR(a.hoje)}, com o que foi gravado em cada venda concluída.`;

  // Painel de Vendas
  const modalidades = vendasPorModalidade(d.vendas, a.mes);
  const pv: Celula[][] = [
    ["PAINEL DE VENDAS"],
    [nota],
    ["Indicador", "Resultado", "Pedidos", "Peças"],
    ["Vendas de hoje", moeda(a.periodos.hoje.receita), a.periodos.hoje.pedidos, a.periodos.hoje.pecas],
    ["Vendas da semana", moeda(a.periodos.semana.receita), a.periodos.semana.pedidos, a.periodos.semana.pecas],
    ["Vendas do mês", moeda(a.periodos.mes.receita), a.periodos.mes.pedidos, a.periodos.mes.pecas],
    ["Vendas do ano", moeda(a.periodos.ano.receita), a.periodos.ano.pedidos, a.periodos.ano.pecas],
    ["Ticket médio (mês)", moeda(a.periodos.mes.ticketMedio)],
    [],
    ["Modalidade", "Total vendido", "Vendido no mês"],
    ...modalidades.map((m): Celula[] => [m.nome, moeda(m.total), moeda(m.mes)]),
  ];
  if (modalidades.length === 0) pv.push(["Nenhuma venda registrada"]);
  pv.push([]);
  pv.push(["Realizado do mês", "Projetado do mês", "Meta do mês", "Atingimento", "Falta para a meta", "Precisa vender por dia", "Ponto de equilíbrio", "Falta para o equilíbrio"]);
  pv.push([moeda(p.atual.receita), moeda(p.progresso.projecaoCentavos), moeda(p.progresso.metaCentavos), pct(p.progresso.progressoMeta), moeda(p.progresso.faltaMetaCentavos), moeda(p.progresso.ritmoMetaDiaCentavos), moeda(p.progresso.pontoEquilibrioCentavos), moeda(p.progresso.faltaPECentavos)]);
  pv.push([]);
  pv.push(["Semana: de segunda-feira até hoje. Valores das vendas já com desconto. Projetado: realizado ÷ dias passados × dias do mês."]);
  if (p.progresso.pontoEquilibrioCentavos !== null)
    pv.push([`Ponto de equilíbrio: despesas do mês ÷ margem de contribuição ${p.fonteMC === "tres_meses" ? "dos 3 meses anteriores (o mês ainda não tem venda)" : "do mês"} (${((p.mcUsada ?? 0) * 100).toFixed(2).replace(".", ",")}%).`]);
  else pv.push(["Ponto de equilíbrio: sem vendas recentes para saber a margem de contribuição."]);
  if (p.progresso.metaCentavos === null) pv.push(["Meta do mês: não cadastrada (cadastre no Dashboard)."]);
  XLSX.utils.book_append_sheet(wb, quadro(pv, [24, 16, 16, 13, 16, 18, 17, 19]), "Painel de Vendas");

  // DRE (um mês por coluna)
  const compras = comprasPorMes(d.movimentos);
  const metaDoMes = new Map(a.metas.map((m) => [m.mes, m.metaCentavos]));
  const cols = a.dres;
  const linhaDRE = (rotulo: string, f: (x: (typeof cols)[number]) => Celula): Celula[] => [rotulo, ...cols.map(f)];
  const neg = (c: number) => moeda(c === 0 ? 0 : -c);
  const dre: Celula[][] = [
    ["DRE SIMPLIFICADA"],
    [`${nota} Mês atual parcial (até ${diaBR(a.hoje)}).`],
    ["Indicador", ...cols.map((x) => nomeDoMes(x.mes, true) + (x.mes === a.mes ? "*" : ""))],
    linhaDRE("Receita Bruta", (x) => moeda(x.vendas.receitaBruta)),
    linhaDRE("(−) Descontos", (x) => neg(x.vendas.descontos)),
    linhaDRE("Receita líquida de vendas", (x) => moeda(x.vendas.receita)),
    linhaDRE("(−) Impostos", (x) => neg(x.vendas.impostos)),
    linhaDRE("(−) Taxas de pagamento e canal", (x) => neg(x.vendas.taxas)),
    linhaDRE("(−) Custo das peças vendidas", (x) => neg(x.vendas.cmv)),
    linhaDRE("Margem de contribuição", (x) => moeda(x.vendas.margemContribuicao)),
    linhaDRE("Margem de contribuição (%)", (x) => pct(x.vendas.receita > 0 ? x.vendas.mcPercentual : null)),
    linhaDRE("(−) Despesas fixas", (x) => neg(x.despesas.fixas)),
    linhaDRE("(−) Outras despesas", (x) => neg(x.despesas.outras)),
    linhaDRE("Resultado do mês", (x) => moeda(x.resultado)),
    linhaDRE("Resultado (%)", (x) => pct(x.resultadoPercentual)),
    [],
    linhaDRE("Pedidos", (x) => x.vendas.pedidos),
    linhaDRE("Peças vendidas", (x) => x.vendas.pecas),
    linhaDRE("Ticket médio", (x) => moeda(x.vendas.ticketMedio)),
    linhaDRE("Meta Mensal", (x) => moeda(metaDoMes.get(x.mes) ?? null)),
    linhaDRE("Resultado x Meta (faturamento ÷ meta)", (x) => {
      const m = metaDoMes.get(x.mes);
      return m ? pct(x.vendas.receita / m) : null;
    }),
    linhaDRE("Compras de mercadoria (entradas)", (x) => moeda(compras.get(x.mes) ?? 0)),
    [],
    ["Estoque atual (a custo)", moeda(valorEstoqueCentavos)],
    [],
    ["* mês atual, ainda em andamento. Compras não entram no resultado: o custo entra quando a peça é vendida (custo das peças vendidas)."],
  ];
  XLSX.utils.book_append_sheet(wb, quadro(dre, [38, ...cols.map(() => 13)]), "DRE");

  // Dashboard Executivo (mês atual, como o Dashboard do sistema)
  const top = p.maisLucrativos;
  const pior = p.menosLucrativos;
  const indicadores: [string, Celula][] = [
    ["Faturamento do mês", moeda(p.atual.receita)],
    ["Resultado do mês", moeda(p.dre.resultado)],
    ["Margem de contribuição do mês", moeda(p.atual.margemContribuicao)],
    ["Estoque (a custo)", moeda(valorEstoqueCentavos)],
    ["Meta", moeda(p.progresso.metaCentavos)],
    ["Atingimento", pct(p.progresso.progressoMeta)],
    ["Produtos Cadastrados (ativos)", a.produtosAtivos],
    ["Ticket Médio do mês", moeda(p.atual.ticketMedio)],
    ["Peças vendidas no mês", p.atual.pecas],
    ["Faturamento do mês anterior", moeda(p.anterior.receita)],
    ["Variação sobre o mês anterior", pct(p.variacaoReceita)],
    ["Valor parado (60+ dias sem vender)", moeda(p.valorParadoCentavos)],
  ];
  const linhasDash = Math.max(indicadores.length, 5);
  const dash: Celula[][] = [["DASHBOARD EXECUTIVO"], [`Mês: ${parcial}. ${nota}`], ["Indicador", "Valor", null, "TOP 5 RENTÁVEIS", "Lucro", null, "MENOR RENTABILIDADE", "Lucro"]];
  for (let k = 0; k < linhasDash; k++) {
    const ind = indicadores[k];
    const t = top[k];
    const w = pior[k];
    dash.push([
      ind?.[0] ?? null,
      ind?.[1] ?? null,
      null,
      t ? t.nome : k === 0 ? "Nenhum produto com lucro no mês" : null,
      t ? moeda(t.resultado) : null,
      null,
      w ? w.nome : k === 0 ? "Nenhum produto com prejuízo no mês" : null,
      w ? moeda(w.resultado) : null,
    ]);
  }
  dash.push([], ["Lucro dos produtos: resultado das vendas do mês (margem de contribuição − parte das despesas fixas gravada em cada venda)."]);
  XLSX.utils.book_append_sheet(wb, quadro(dash, [34, 16, 3, 34, 13, 3, 34, 13]), "Dashboard Executivo");

  // Curva ABC (12 meses, por faturamento)
  const obs = { A: "Alta importância", B: "Média importância", C: "Baixa importância" } as const;
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "CURVA ABC",
      ["Produto", "Faturamento", "% Part.", "Acum.", "Classe", "Obs", "Peças vendidas", "Resultado"],
      a.abc.linhas.map((l) => [l.item.nome, l.valor / 100, l.participacao, l.acumulado, l.classe, obs[l.classe], l.item.pecas, l.item.resultado / 100]),
      { 1: MOEDA, 2: PCT, 3: PCT, 7: MOEDA },
      [36, 14, 9, 9, 7, 18, 10, 13],
      [`Faturamento de ${diaBR(a.abc.de)} a ${diaBR(a.abc.ate)}. A: até 80% acumulado; B: até 95%; C: o restante (o primeiro produto é sempre A).`],
    ),
    "Curva ABC",
  );

  // Metas
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "METAS COMERCIAIS",
      ["Mês", "Meta de faturamento", "Realizado", "Atingimento", "Falta para a meta", "Meta de peças", "Peças vendidas", "Observações"],
      a.metas.map((m) => [nomeDoMes(m.mes) + (m.mes === a.mes ? " (em andamento)" : ""), reais(m.metaCentavos), m.realizadoCentavos / 100, m.atingimento, reais(m.faltaCentavos), m.metaPecas, m.pecasVendidas, m.observacoes]),
      { 1: MOEDA, 2: MOEDA, 3: PCT, 4: MOEDA },
      [26, 16, 14, 11, 14, 11, 11, 30],
      ["Metas cadastradas no Dashboard. Realizado = faturamento das vendas concluídas (com desconto)."],
    ),
    "Metas",
  );

  // Giro Estoque (90 dias)
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "GIRO DE ESTOQUE",
      ["Código", "Produto", "Categoria", "Saldo atual", "Vendidas (90 dias)", "Estoque inicial", "Estoque médio", "Giro (vezes)", "Cobertura (dias)", "Última venda", "Dias sem vender", "Situação", "Valor em estoque"],
      a.giro.map((g) => [
        g.sku,
        g.nome,
        g.categoria,
        g.saldo,
        g.vendidas,
        g.estoqueInicial,
        g.estoqueMedio,
        g.giro === null ? null : Math.round(g.giro * 100) / 100,
        g.coberturaDias === null ? null : Math.round(g.coberturaDias),
        g.ultimaVenda ? dataDoDia(g.ultimaVenda) : null,
        g.diasParado,
        g.parada ? "PARADA" : g.saldo <= 0 ? "SEM ESTOQUE" : "OK",
        reais((g.custoCentavos ?? 0) * Math.max(0, g.saldo)),
      ]),
      { 12: MOEDA },
      [12, 32, 14, 9, 11, 10, 10, 9, 10, 11, 10, 12, 14],
      [`Produtos ativos, nos 90 dias até ${diaBR(a.hoje)}. Giro = vendidas ÷ estoque médio. Parada = tem estoque e está há 60 dias ou mais sem vender.`],
    ),
    "Giro Estoque",
  );

  // Alertas
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "ALERTAS",
      ["Tipo", "Código", "Item", "Detalhe"],
      a.alertas.length ? a.alertas.map((x) => [x.tipo, x.codigo, x.item, x.detalhe]) : [["Nenhum alerta", null, null, null]],
      {},
      [20, 16, 40, 52],
      [`Situação em ${diaBR(a.hoje)}, a mesma do Dashboard.`],
    ),
    "Alertas",
  );
}

export function montarPlanilha(d: DadosExportacao): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  // Precificação (valores calculados pelo sistema; as diferenças de fórmula estão na aba Exportação)
  const precif = d.produtos.map((p) => [
    p.sku,
    p.nome,
    p.categoria,
    p.fornecedor,
    reais(p.custoCompraCentavos),
    reais(p.freteCentavos),
    d.taxas.imposto,
    reais(p.outrosCentavos),
    reais(p.rateioPorPecaCentavos),
    d.taxas.cartao,
    d.taxas.comissao,
    reais(p.custoBaseCentavos),
    p.margemDesejada,
    reais(p.sugeridoCentavos),
    reais(p.praticadoCentavos),
    p.margemLucro,
    p.status,
    reais(p.lucroCentavos),
    p.markupPercentual,
    p.margemContribuicao,
    null,
  ]);
  const pecas = d.custosFixos.pecasPrevistas ?? 0;
  const custoFixoPorPeca = pecas > 0 ? d.custosFixos.mensalCentavos / 100 / pecas : 0;
  const wsPrecif = aba(
    "PRECIFICAÇÃO DE MERCADORIAS",
    ["Código", "Produto", "Categoria", "Fornecedor", "Custo de compra", "Frete unitário", "Impostos (%)", "Outros custos", "Custo fixo por peça", "Taxa de cartão (%)", "Comissão de venda (%)", "Custo base total", "Margem mínima (%)", "Preço de venda sugerido", "Preço de venda praticado", "Margem aplicada (%)", "Status", "Lucro por peça estimado", "Markup (%)", "Margem Contribuição (%)", "Lucro Mensal Projetado"],
    precif,
    { 4: MOEDA, 5: MOEDA, 6: PCT, 7: MOEDA, 8: MOEDA, 9: PCT, 10: PCT, 11: MOEDA, 12: PCT, 13: MOEDA, 14: MOEDA, 15: PCT, 17: MOEDA, 18: PCT, 19: PCT, 20: MOEDA },
    [10, 30, 14, 18, 12, 11, 10, 11, 12, 11, 11, 12, 11, 13, 13, 12, 18, 12, 10, 12, 12],
    ["CUSTOS FIXOS MENSAIS", "Valor mensal", "Peças previstas/mês", "Custo fixo por peça", d.custosFixos.mensalCentavos / 100, pecas, { f: "IFERROR(E2/F2,0)", v: custoFixoPorPeca }],
  );
  for (const ref of ["E2", "G2"]) if (wsPrecif[ref]) wsPrecif[ref].z = MOEDA;
  XLSX.utils.book_append_sheet(wb, wsPrecif, "Precificação");

  // Estoque (uma linha por cor/tamanho; código = SKU da variante)
  const estoque = agregarEstoque(d.variantes, d.movimentos);
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "CONTROLE DE ESTOQUE",
      ["Código", "Produto", "Categoria", "Estoque inicial", "Entradas", "Saídas", "Saldo atual", "Estoque mínimo", "Situação", "Valor em estoque"],
      estoque.map((e, i) => {
        const r = i + 4;
        return [e.sku, e.produto, e.categoria, 0, e.entradas, e.saidas, { f: `D${r}+E${r}-F${r}`, v: e.saldo }, e.minimo, { f: `IF(G${r}<=0,"SEM ESTOQUE",IF(G${r}<=H${r},"REPOR","OK"))`, v: e.situacao }, reais(e.valorCentavos)];
      }),
      { 9: MOEDA },
      [16, 36, 14, 10, 10, 10, 11, 11, 13, 14],
    ),
    "Estoque",
  );

  // Mov. Estoque (entradas, ajustes e devoluções avulsas)
  const porVariante = new Map(d.variantes.map((v) => [v.variante_id, v]));
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "MOVIMENTAÇÕES DE ESTOQUE",
      ["Data", "Documento", "Tipo", "Código", "Produto", "Quantidade", "Custo unitário", "Valor total", "Observação"],
      movimentosManuais(d.movimentos).map((m, i) => {
        const r = i + 4;
        const v = porVariante.get(m.variante_id);
        const custo = reais(m.custoUnitarioCentavos);
        return [dataExcel(m.data), m.documento, m.tipoPlanilha, v?.sku ?? null, v?.produto ?? null, m.quantidadePlanilha, custo, { f: `IFERROR(F${r}*G${r},0)`, v: (custo ?? 0) * m.quantidadePlanilha }, m.observacaoPlanilha];
      }),
      { 6: MOEDA, 7: MOEDA },
      [11, 16, 9, 16, 36, 10, 12, 12, 30],
    ),
    "Mov. Estoque",
  );

  // Vendas (só pedidos concluídos)
  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "CONTROLE DE VENDAS",
      ["Data", "Nº venda", "Cliente", "Código", "Produto", "Quantidade", "Preço unitário", "Desconto", "Valor total", "Modalidade", "Vendedor", "Dia", "Semana", "Mês", "Ano"],
      d.vendas.map((v, i) => {
        const r = i + 4;
        const dt = dataExcel(v.data);
        const preco = v.precoCentavos / 100;
        const desc = v.descontoCentavos / 100;
        return [dt, v.numero, v.cliente, v.sku, v.produto, v.quantidade, preco, desc, { f: `F${r}*G${r}-H${r}`, v: (v.quantidade * v.precoCentavos - v.descontoCentavos) / 100 }, v.modalidade, v.canal, dt.getUTCDate(), semanaExcel(dt), MESES[dt.getUTCMonth()]!, dt.getUTCFullYear()];
      }),
      { 6: MOEDA, 7: MOEDA, 8: MOEDA },
      [11, 9, 22, 16, 36, 10, 12, 10, 12, 14, 14, 6, 8, 10, 7],
    ),
    "Vendas",
  );

  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "CADASTRO DE FORNECEDORES",
      ["Código", "Razão social / Nome", "Nome fantasia", "CNPJ/CPF", "Contato", "Telefone", "E-mail", "Endereço", "Cidade", "UF", "Prazo de pagamento", "Status"],
      d.fornecedores.map((f) => [f.codigo, f.nome, f.fantasia ?? null, f.documento, f.contato ?? null, f.telefone, f.email, f.endereco, f.cidade, f.uf, f.prazoDias ?? null, f.ativo ? "Ativo" : "Inativo"]),
      {},
      [10, 28, 20, 18, 18, 16, 24, 28, 16, 5, 10, 9],
    ),
    "Fornecedores",
  );

  XLSX.utils.book_append_sheet(
    wb,
    aba(
      "CADASTRO DE CLIENTES",
      ["Código", "Nome / Razão social", "CPF/CNPJ", "Telefone", "E-mail", "Endereço", "Cidade", "UF", "Data de cadastro", "Limite de crédito", "Condição de pagamento", "Status", "Observação"],
      d.clientes.map((c) => [c.codigo, c.nome, c.documento, c.telefone, c.email, c.endereco, c.cidade, c.uf, c.criadoEm ? dataExcel(c.criadoEm) : null, null, null, c.ativo ? "Ativo" : "Inativo", c.observacoes ?? null]),
      {},
      [10, 28, 16, 16, 24, 28, 16, 5, 12, 10, 14, 9, 30],
    ),
    "Clientes",
  );

  if (d.analise) abasDeAnalise(wb, d, d.analise, estoque.reduce((t, e) => t + e.valorCentavos, 0));

  const geradoEm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(d.geradoEm);
  const leia = XLSX.utils.aoa_to_sheet([
    [`${d.nomeLoja}: planilha exportada do DG Gestão`],
    [`Gerada em ${geradoEm} (horário de Brasília), com os dados reais do sistema.`],
    [],
    ["Diferenças em relação às fórmulas da planilha original"],
    ["Impostos (%): no sistema o imposto é sobre o preço de venda (como no Simples), não sobre o custo."],
    ["Custo fixo por peça: é a parte das despesas fixas que cada peça paga no preço praticado (rateio % ou valor por peça, como em Configurações)."],
    ["Taxa de cartão e comissão: da forma de pagamento e do canal marcados como padrão de precificação."],
    ["Custo base total: compra + frete + embalagem + outros + taxa fixa por venda."],
    ["Margem aplicada (%): margem de lucro estimada depois de taxas, impostos e despesas fixas."],
    ["Estoque: uma linha por cor e tamanho (código = SKU da variante). Ajustes de contagem aparecem em Mov. Estoque como Entrada ou Saída."],
    ["Vendas: só pedidos concluídos. O desconto do pedido foi repartido entre as peças. Vendedor = canal de venda."],
    ["A planilha original usa a coluna 12 (custo base) como preço unitário em Vendas; aqui o preço é o realmente cobrado."],
    ...(d.analise
      ? [
          [],
          ["Abas de análise (calculadas pelo sistema na data da exportação; na planilha original eram números de exemplo)"],
          ["Painel de Vendas: hoje, semana (segunda a hoje), mês e ano; total por modalidade; realizado, projetado, meta e ponto de equilíbrio do mês."],
          ["DRE: um mês por coluna, do primeiro mês com venda nos últimos 12 até o atual. Resultado = margem de contribuição − despesas do mês."],
          ["Dashboard Executivo: indicadores do mês atual e os produtos que mais e menos deram lucro no mês."],
          ["Curva ABC: faturamento dos últimos 12 meses. O exemplo da planilha original marcava 96% acumulado como B; aqui B vai até 95%."],
          ["Metas: metas cadastradas no Dashboard e o realizado de cada mês. Giro Estoque: últimos 90 dias. Alertas: os mesmos do Dashboard."],
          ["Estas abas são valores, não fórmulas: mudar as abas de cadastro não muda estas abas. Exporte de novo para atualizar."],
        ]
      : []),
  ]);
  leia["!cols"] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(wb, leia, "Exportação");
  return wb;
}

/** Bytes do .xlsx pronto para download. */
export function planilhaEmBytes(wb: XLSX.WorkBook): Uint8Array {
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx", cellDates: true }) as ArrayBuffer);
}
