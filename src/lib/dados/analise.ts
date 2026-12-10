import "server-only";
import { custosDiretos } from "@/lib/financeiro/composicao";
import { precificarProduto, type ContextoLoja, type ContextoLojaEntrada, type ProdutoParaPrecificar } from "@/lib/financeiro/contexto";
import type { Periodicidade } from "@/lib/financeiro/periodicidade";
import type { StatusRentabilidade } from "@/lib/financeiro/status";
import { normalizarConta } from "@/lib/despesas/contas";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import type { DespesaDRE } from "@/lib/relatorios/dre";
import type { MovimentoGiro } from "@/lib/relatorios/giro";
import { pedidoDaDevolucao, type PedidoAnalise } from "@/lib/relatorios/vendas";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { partesSP } from "@/lib/tarefas/datas";
import { buscarTodas, exigir } from "./consultas";
import { carregarLoja } from "./loja";
import { produtoParaPrecificar } from "./mapeadores";

export interface ProdutoAnalise extends ProdutoParaPrecificar {
  id: string;
  sku: string;
  nome: string;
  categoria: string | null;
  ativo: boolean;
  /** CD por peça, sem o rateio (o mesmo do estoque). */
  custoCentavos: number | null;
  precoCentavos: number | null;
  /** Soma das variantes ativas com saldo positivo. */
  saldo: number;
  status: StatusRentabilidade;
  lucroEstimadoCentavos: number | null;
  margemLucro: number | null;
  /** Preço com lucro zero (sem margem), para sugerir promoção sem prejuízo. */
  precoMinimoCentavos: number | null;
}

export interface VarianteAnalise {
  id: string;
  produto_id: string;
  sku: string;
  tamanho: string | null;
  cor: string | null;
  estoque_minimo: number;
  saldo: number;
  ativo: boolean;
}

export interface MetaMes {
  mes: string;
  faturamentoCentavos: number;
  pecas: number | null;
  observacoes: string | null;
}

export interface DadosAnalise {
  hoje: string;
  pedidos: PedidoAnalise[];
  nomes: { formas: Record<string, string>; canais: Record<string, string>; clientes: Record<string, string> };
  produtos: ProdutoAnalise[];
  variantes: VarianteAnalise[];
  movimentos: MovimentoGiro[];
  /** Último dia de venda (não cancelada) de cada produto, de todos os tempos. */
  ultimaVenda: Record<string, string>;
  despesas: DespesaDRE[];
  metas: MetaMes[];
  contexto: ContextoLoja;
  entradas: ContextoLojaEntrada;
}

const n = (v: number | string | null) => (v === null ? null : Number(v));

const COLUNAS_PEDIDO =
  "id, numero, data, status, cliente_id, forma_pagamento_id, canal_id, desconto_pedido_centavos, taxa_pagamento_snapshot, taxa_fixa_pagamento_snapshot_centavos, taxa_canal_snapshot, comissao_snapshot, imposto_snapshot, rf_snapshot, pedido_itens(id, variante_id, descricao_snapshot, quantidade, preco_unitario_centavos, desconto_centavos, custo_unitario_snapshot_centavos, fixo_por_peca_snapshot_centavos)";

/** Pedidos concluídos e cancelados (rascunhos não) a partir de `desde` ("AAAA-MM-DD" em São Paulo; null = todos). */
function buscarLinhasPedidos(supabase: ClienteSupabase, desde: string | null) {
  return buscarTodas((de, ate) => {
    let q = supabase.from("pedidos").select(COLUNAS_PEDIDO).neq("status", "rascunho");
    // Meia-noite de São Paulo (UTC−3, sem horário de verão desde 2019).
    if (desde) q = q.gte("data", `${desde}T00:00:00-03:00`);
    return q.order("data").order("id").range(de, ate);
  }, "pedidos");
}

type LinhaPedido = Awaited<ReturnType<typeof buscarLinhasPedidos>>[number];

function pedidoDeLinha(p: LinhaPedido, produtoDaVariante: ReadonlyMap<string, string>): PedidoAnalise {
  return {
    id: p.id,
    numero: Number(p.numero),
    data: p.data,
    status: p.status as PedidoAnalise["status"],
    cliente_id: p.cliente_id,
    forma_pagamento_id: p.forma_pagamento_id,
    canal_id: p.canal_id,
    desconto_pedido_centavos: Number(p.desconto_pedido_centavos),
    taxa_pagamento_snapshot: Number(p.taxa_pagamento_snapshot),
    taxa_fixa_pagamento_snapshot_centavos: Number(p.taxa_fixa_pagamento_snapshot_centavos),
    taxa_canal_snapshot: Number(p.taxa_canal_snapshot),
    comissao_snapshot: Number(p.comissao_snapshot),
    imposto_snapshot: Number(p.imposto_snapshot),
    rf_snapshot: Number(p.rf_snapshot),
    itens: (p.pedido_itens ?? []).map((i) => ({
      id: i.id,
      variante_id: i.variante_id,
      produto_id: produtoDaVariante.get(i.variante_id) ?? null,
      descricao: i.descricao_snapshot,
      quantidade: i.quantidade,
      preco_unitario_centavos: Number(i.preco_unitario_centavos),
      desconto_centavos: Number(i.desconto_centavos),
      custo_unitario_snapshot_centavos: Number(i.custo_unitario_snapshot_centavos),
      fixo_por_peca_snapshot_centavos: Number(i.fixo_por_peca_snapshot_centavos),
    })),
  };
}

/**
 * Devoluções a partir de `desde`, cada uma com o pedido original inteiro (que pode ser de antes do período).
 * Sem a migration 0010 (tabela ausente), nenhuma.
 */
async function buscarDevolucoes(supabase: ClienteSupabase, desde: string | null) {
  let q = supabase.from("devolucoes").select(`id, data, devolucao_itens(pedido_item_id, quantidade, voltou_estoque), pedidos(${COLUNAS_PEDIDO})`);
  if (desde) q = q.gte("data", `${desde}T00:00:00-03:00`);
  const r = await q.order("data").limit(5000);
  return r.error ? [] : r.data;
}

/** Pedidos do período mais as devoluções do período como pedidos ao contrário. */
async function pedidosComDevolucoes(supabase: ClienteSupabase, desde: string | null, produtoDaVariante: () => ReadonlyMap<string, string>) {
  const [linhas, devs] = await Promise.all([buscarLinhasPedidos(supabase, desde), buscarDevolucoes(supabase, desde)]);
  return () => {
    const mapa = produtoDaVariante();
    const pedidos = linhas.map((p) => pedidoDeLinha(p, mapa));
    for (const d of devs) {
      if (!d.pedidos || d.pedidos.status !== "concluido") continue;
      pedidos.push(pedidoDaDevolucao(pedidoDeLinha(d.pedidos, mapa), { data: d.data, itens: d.devolucao_itens }));
    }
    return pedidos;
  };
}

/** Só os pedidos (sem produto de cada item), para resumos rápidos como o dos simuladores. Já descontam as devoluções. */
export async function carregarPedidosAnalise(supabase: ClienteSupabase, desde: string | null): Promise<PedidoAnalise[]> {
  return (await pedidosComDevolucoes(supabase, desde, () => new Map()))();
}

/** Pedidos a partir de `desde` ("AAAA-MM-DD" em São Paulo; null = todos) e o resto que os relatórios usam. */
export async function carregarAnalise(supabase: ClienteSupabase, opcoes: { desde: string | null }): Promise<DadosAnalise> {
  let produtoDaVariante: ReadonlyMap<string, string> = new Map();
  const [loja, produtos, categorias, variantes, saldos, movs, pedidos, despesas, metas, clientes] = await Promise.all([
    carregarLoja(supabase),
    supabase.from("produtos").select("*").order("nome").then((r) => exigir(r, "produtos")),
    supabase.from("categorias").select("id, nome").then((r) => exigir(r, "categorias")),
    supabase.from("produto_variantes").select("id, produto_id, ativo").then((r) => exigir(r, "variantes")),
    supabase.from("estoque_saldos").select("variante_id, produto_id, sku, tamanho, cor, estoque_minimo, saldo").then((r) => exigir(r, "estoque")),
    buscarTodas(
      (de, ate) => supabase.from("movimentacoes_estoque").select("variante_id, tipo, quantidade, data, pedido_id, documento").order("data").order("id").range(de, ate),
      "movimentações",
    ),
    pedidosComDevolucoes(supabase, opcoes.desde, () => produtoDaVariante),
    supabase.from("despesas").select("descricao, valor_centavos, periodicidade, tipo, ativa, data_referencia, categoria_id").then((r) => exigir(r, "despesas")),
    supabase.from("metas").select("mes, faturamento_centavos, pecas, observacoes").order("mes").then((r) => exigir(r, "metas")),
    supabase.from("clientes").select("id, nome").then((r) => exigir(r, "clientes")),
  ]);

  const nomeCategoria = new Map(categorias.map((c) => [c.id, c.nome]));
  produtoDaVariante = new Map(variantes.map((v) => [v.id, v.produto_id]));
  const varianteAtiva = new Map(variantes.map((v) => [v.id, v.ativo]));

  const listaVariantes: VarianteAnalise[] = saldos
    .filter((s) => s.variante_id && s.produto_id)
    .map((s) => ({
      id: s.variante_id!,
      produto_id: s.produto_id!,
      sku: s.sku ?? "",
      tamanho: s.tamanho,
      cor: s.cor,
      estoque_minimo: Number(s.estoque_minimo ?? 0),
      saldo: Number(s.saldo ?? 0),
      ativo: varianteAtiva.get(s.variante_id!) ?? true,
    }));
  const saldoProduto = new Map<string, number>();
  for (const v of listaVariantes) if (v.ativo && v.saldo > 0) saldoProduto.set(v.produto_id, (saldoProduto.get(v.produto_id) ?? 0) + v.saldo);

  // Vendas canceladas geram "devolução" com o mesmo pedido: a saída delas não conta como venda.
  // (Troca e devolução parcial também geram "devolucao", mas com outro documento: o pedido continua valendo.)
  const cancelados = new Set(movs.filter((m) => m.tipo === "devolucao" && m.pedido_id && m.documento === "Cancelamento").map((m) => m.pedido_id!));
  const movimentos: MovimentoGiro[] = [];
  const ultimaVenda: Record<string, string> = {};
  for (const m of movs) {
    const produto = produtoDaVariante.get(m.variante_id);
    if (!produto) continue;
    const dia = partesSP(m.data).dia;
    movimentos.push({ produto_id: produto, quantidade: m.quantidade, dia });
    if (m.tipo === "saida" && !(m.pedido_id && cancelados.has(m.pedido_id)) && (!ultimaVenda[produto] || dia > ultimaVenda[produto]!)) ultimaVenda[produto] = dia;
  }

  const listaPedidos = pedidos();
  // A última venda também vem dos pedidos concluídos carregados (caso falte o movimento de estoque de alguma venda).
  for (const p of listaPedidos) {
    if (p.status !== "concluido" || p.devolucao) continue;
    const dia = partesSP(p.data).dia;
    for (const i of p.itens) if (i.produto_id && (!ultimaVenda[i.produto_id] || dia > ultimaVenda[i.produto_id]!)) ultimaVenda[i.produto_id] = dia;
  }

  const ctx = loja.contexto;
  const listaProdutos: ProdutoAnalise[] = produtos.map((p) => {
    const base = produtoParaPrecificar(p);
    const r = precificarProduto(base, ctx);
    const cd = custosDiretos({
      custoAquisicaoCentavos: base.custoAquisicaoCentavos,
      freteRateadoCentavos: base.freteRateadoCentavos,
      embalagemCentavos: base.embalagemCentavos,
      outrosCustosCentavos: base.outrosCustosCentavos,
    });
    return {
      ...base,
      id: p.id,
      sku: p.sku,
      nome: p.nome,
      categoria: p.categoria_id ? (nomeCategoria.get(p.categoria_id) ?? null) : null,
      ativo: p.ativo,
      custoCentavos: cd === null ? null : cd.toNumber(),
      precoCentavos: n(p.preco_praticado_centavos),
      saldo: saldoProduto.get(p.id) ?? 0,
      status: r.status,
      lucroEstimadoCentavos: r.centavos.lucroEstimado,
      margemLucro: r.razoes.margemLucro,
      precoMinimoCentavos: r.centavos.precoMinimo,
    };
  });

  return {
    hoje: diaEmSaoPaulo(new Date()),
    pedidos: listaPedidos,
    nomes: {
      formas: Object.fromEntries(loja.formas.map((f) => [f.id, f.nome])),
      canais: Object.fromEntries(loja.canais.map((c) => [c.id, c.nome])),
      clientes: Object.fromEntries(clientes.map((c) => [c.id, c.nome])),
    },
    produtos: listaProdutos,
    variantes: listaVariantes,
    movimentos,
    ultimaVenda,
    despesas: despesas.map((d) => ({
      descricao: d.descricao,
      valorCentavos: Number(d.valor_centavos),
      periodicidade: d.periodicidade as Periodicidade,
      tipo: d.tipo === "variavel" ? "variavel" : "fixa",
      ativa: d.ativa,
      dataReferencia: d.data_referencia,
      categoria: d.categoria_id ? (nomeCategoria.get(d.categoria_id) ?? null) : null,
    })),
    metas: metas.map((m) => ({ mes: m.mes.slice(0, 7), faturamentoCentavos: Number(m.faturamento_centavos), pecas: m.pecas, observacoes: m.observacoes })),
    contexto: ctx,
    entradas: loja.entradas,
  };
}

/** O que o dashboard usa além dos números: aniversários, tarefas abertas e sugestões de reajuste sem revisão. */
export async function carregarExtrasPainel(supabase: ClienteSupabase) {
  const [clientes, tarefas, reajustesPendentes] = await Promise.all([
    supabase.from("clientes").select("id, nome, data_nascimento, ativo").not("data_nascimento", "is", null).then((r) => exigir(r, "clientes")),
    supabase.from("tarefas").select("id, titulo, status, inicio, fim, recorrencia, prioridade").neq("status", "feito").then((r) => exigir(r, "tarefas")),
    supabase
      .from("eventos_recalculo")
      .select("id", { count: "exact", head: true })
      .is("revisado_em", null)
      .then((r) => {
        if (r.error) exigir(r, "reajustes pendentes");
        return r.count ?? 0;
      }),
  ]);
  return { clientes, tarefas, reajustesPendentes };
}

/**
 * Extras do Início que dependem de migrations novas ou só servem para o guia:
 * contas a pagar não pagas até `ate` (inclui atrasadas) e quantas clientes existem.
 * Sem a tabela de contas (migration 0010), `contasDisponivel` vem false e a lista vazia.
 */
export async function carregarInicio(supabase: ClienteSupabase, ate: string) {
  const [contas, clientes] = await Promise.all([
    // "*": com e sem pago_centavos (migration 0012). pago_em nulo = ainda tem saldo (inclui as parciais).
    supabase.from("contas_pagar").select("*").is("pago_em", null).lte("vencimento", ate).order("vencimento").limit(200),
    supabase.from("clientes").select("id", { count: "exact", head: true }),
  ]);
  return {
    contasDisponivel: !contas.error,
    contas: (contas.data ?? []).map((c) => {
      const n = normalizarConta(c);
      return { id: n.id, descricao: n.descricao, valor_centavos: n.valor_centavos, vencimento: n.vencimento, pago_em: n.pago_em, pago_centavos: n.pago_centavos };
    }),
    totalClientes: clientes.count ?? 0,
  };
}
