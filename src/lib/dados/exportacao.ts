import "server-only";
import { rotuloVariante } from "@/lib/estoque/painel";
import { custosDiretos } from "@/lib/financeiro/composicao";
import { precificarProduto } from "@/lib/financeiro/contexto";
import { ROTULO_STATUS } from "@/lib/financeiro/status";
import { repartirDesconto, type DadosExportacao, type ItemVendaExportado, type MovimentoExportado } from "@/lib/planilha/exportar";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { inicioDosDadosDaPlanilha, montarAnalisePlanilha } from "@/lib/planilha/analise";
import { carregarAnalise, carregarExtrasPainel } from "./analise";
import { buscarTodas, exigir } from "./consultas";
import { carregarLoja } from "./loja";
import { produtoParaPrecificar } from "./mapeadores";
import { listarProdutos } from "./produtos";

const n = (v: number | string | null) => (v === null ? null : Number(v));

export async function carregarDadosExportacao(supabase: ClienteSupabase): Promise<DadosExportacao> {
  const hoje = diaEmSaoPaulo(new Date());
  const [loja, produtos, saldos, movs, pedidos, fornecedores, clientes, dadosAnalise, extras] = await Promise.all([
    carregarLoja(supabase),
    listarProdutos(supabase),
    supabase.from("estoque_saldos").select("variante_id, produto_id, sku, tamanho, cor, estoque_minimo").order("sku").then((r) => exigir(r, "estoque")),
    buscarTodas(
      (de, ate) =>
        supabase
          .from("movimentacoes_estoque")
          .select("variante_id, data, tipo, quantidade, custo_unitario_centavos, documento, observacao, pedido_id")
          .order("data")
          .order("id")
          .range(de, ate),
      "movimentações",
    ),
    buscarTodas(
      (de, ate) =>
        supabase
          .from("pedidos")
          .select("numero, data, cliente_id, forma_pagamento_id, canal_id, desconto_pedido_centavos, pedido_itens(variante_id, descricao_snapshot, quantidade, preco_unitario_centavos, desconto_centavos)")
          .eq("status", "concluido")
          .order("data")
          .order("id")
          .range(de, ate),
      "pedidos",
    ),
    supabase.from("fornecedores").select("*").order("nome").then((r) => exigir(r, "fornecedores")),
    supabase.from("clientes").select("*").order("nome").then((r) => exigir(r, "clientes")),
    carregarAnalise(supabase, { desde: inicioDosDadosDaPlanilha(hoje) }),
    carregarExtrasPainel(supabase),
  ]);
  const ctx = loja.contexto;
  const cfg = ctx.configuracao;
  const produtoPorId = new Map(produtos.map((p) => [p.id, p]));
  const skuVariante = new Map(saldos.map((s) => [s.variante_id, s.sku ?? ""]));
  const nomes = new Map<string, string>([...loja.formas, ...loja.canais, ...clientes].map((x) => [x.id, x.nome]));

  const vendas: ItemVendaExportado[] = [];
  for (const p of pedidos) {
    const itens = p.pedido_itens ?? [];
    const partes = repartirDesconto(
      itens.map((i) => ({ valorCentavos: i.quantidade * Number(i.preco_unitario_centavos) - Number(i.desconto_centavos) })),
      Number(p.desconto_pedido_centavos),
    );
    itens.forEach((i, k) =>
      vendas.push({
        data: p.data,
        numero: Number(p.numero),
        cliente: p.cliente_id ? (nomes.get(p.cliente_id) ?? null) : null,
        sku: skuVariante.get(i.variante_id) ?? "",
        produto: i.descricao_snapshot,
        quantidade: i.quantidade,
        precoCentavos: Number(i.preco_unitario_centavos),
        descontoCentavos: Number(i.desconto_centavos) + partes[k]!,
        modalidade: p.forma_pagamento_id ? (nomes.get(p.forma_pagamento_id) ?? null) : null,
        canal: p.canal_id ? (nomes.get(p.canal_id) ?? null) : null,
      }),
    );
  }

  return {
    geradoEm: new Date(),
    nomeLoja: loja.configuracao?.nome_loja ?? "Dany Gontijo Concept",
    custosFixos: { mensalCentavos: Math.round(ctx.despesasFixasMensaisCentavos.toNumber()), pecasPrevistas: cfg.pecasPrevistasMes },
    taxas: { imposto: cfg.aliquotaImpostoVenda, cartao: ctx.formaPadrao?.taxaPercentual ?? 0, comissao: ctx.canalPadrao?.comissaoPercentual ?? 0 },
    produtos: produtos.map((p) => {
      const r = precificarProduto(produtoParaPrecificar(p), ctx);
      return {
        sku: p.sku,
        nome: p.nome,
        categoria: p.categoria_nome,
        fornecedor: p.fornecedor_nome,
        custoCompraCentavos: n(p.custo_aquisicao_centavos),
        freteCentavos: Number(p.frete_rateado_centavos),
        outrosCentavos: Number(p.embalagem_centavos) + Number(p.outros_custos_centavos),
        rateioPorPecaCentavos: r.centavos.rateioFixo,
        custoBaseCentavos: r.centavos.custosDiretos,
        margemDesejada: p.margem_desejada === null ? cfg.margemPadrao : Number(p.margem_desejada),
        sugeridoCentavos: r.centavos.precoSugerido,
        praticadoCentavos: n(p.preco_praticado_centavos),
        margemLucro: r.razoes.margemLucro,
        status: ROTULO_STATUS[r.status],
        lucroCentavos: r.centavos.lucroEstimado,
        markupPercentual: r.razoes.markupPercentual,
        margemContribuicao: r.razoes.margemContribuicao,
      };
    }),
    variantes: saldos
      .filter((s) => s.variante_id && s.produto_id)
      .map((s) => {
        const p = produtoPorId.get(s.produto_id!);
        const cd = p
          ? custosDiretos({ custoAquisicaoCentavos: n(p.custo_aquisicao_centavos), freteRateadoCentavos: Number(p.frete_rateado_centavos), embalagemCentavos: Number(p.embalagem_centavos), outrosCustosCentavos: Number(p.outros_custos_centavos) })
          : null;
        return {
          variante_id: s.variante_id!,
          sku: s.sku ?? "",
          produto: `${p?.nome ?? "Peça"} · ${rotuloVariante({ tamanho: s.tamanho, cor: s.cor, sku: s.sku ?? "" })}`,
          categoria: p?.categoria_nome ?? null,
          minimo: Number(s.estoque_minimo ?? 0),
          custoCentavos: cd === null ? null : cd.toNumber(),
        };
      }),
    movimentos: movs.map(
      (m): MovimentoExportado => ({
        variante_id: m.variante_id,
        data: m.data,
        tipo: m.tipo as MovimentoExportado["tipo"],
        quantidade: m.quantidade,
        custoUnitarioCentavos: n(m.custo_unitario_centavos),
        documento: m.documento,
        observacao: m.observacao,
        pedido_id: m.pedido_id,
      }),
    ),
    vendas,
    analise: montarAnalisePlanilha({ ...dadosAnalise, ...extras }),
    fornecedores: fornecedores.map((f) => ({
      codigo: f.codigo,
      nome: f.nome,
      fantasia: f.nome_fantasia,
      documento: f.documento,
      contato: f.contato,
      telefone: f.telefone,
      email: f.email,
      endereco: f.endereco,
      cidade: f.cidade,
      uf: f.uf,
      prazoDias: f.prazo_pagamento_dias,
      ativo: f.ativo,
    })),
    clientes: clientes.map((c) => ({
      codigo: c.codigo,
      nome: c.nome,
      documento: c.documento,
      telefone: c.telefone,
      email: c.email,
      endereco: c.endereco,
      cidade: c.cidade,
      uf: c.uf,
      criadoEm: c.criado_em,
      ativo: c.ativo,
      observacoes: c.observacoes,
    })),
  };
}
