/**
 * Exportação para a planilha Excel no mesmo formato da original (docs/PLANILHA.md).
 * Puro: recebe os dados já carregados e devolve um WorkBook do SheetJS.
 * Mesmas abas, mesmos títulos (linha 1), cabeçalhos na linha 3 e dados a partir da linha 4.
 */
import * as XLSX from "xlsx";
import { situacaoEstoque } from "@/lib/estoque/situacao";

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
}

const MOEDA = '"R$" #,##0.00';
const PCT = "0.00%";
const DATA = "dd/mm/yyyy";
const reais = (c: number | null | undefined) => (c === null || c === undefined ? null : c / 100);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

type Celula = string | number | boolean | Date | null | { f: string; v: number | string; z?: string };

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
      if (typeof valor === "object" && !(valor instanceof Date)) cel = { t: typeof valor.v === "number" ? "n" : "s", v: valor.v, f: valor.f, z: valor.z };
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
  ]);
  leia["!cols"] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(wb, leia, "Exportação");
  return wb;
}

/** Bytes do .xlsx pronto para download. */
export function planilhaEmBytes(wb: XLSX.WorkBook): Uint8Array {
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx", cellDates: true }) as ArrayBuffer);
}
