import "server-only";
import { montarPainelEstoque, rotuloVariante, type MovimentoEntrada, type PecaEstoque, type ResumoEstoque } from "@/lib/estoque/painel";
import { custosDiretos } from "@/lib/financeiro/composicao";
import type { ClienteSupabase } from "@/lib/supabase/sessao";
import { exigir } from "./consultas";
import { assinarFotos } from "./produtos";

export interface MovimentoHistorico {
  id: string;
  data: string;
  tipo: MovimentoEntrada["tipo"];
  quantidade: number;
  documento: string | null;
  observacao: string | null;
  custo_unitario_centavos: number | null;
  peca: string;
  variante: string;
  pedido_id: string | null;
}

export interface DadosEstoque {
  pecas: PecaEstoque[];
  resumo: ResumoEstoque;
  categorias: string[];
  historico: MovimentoHistorico[];
}

const DIAS_GIRO = 30;

export async function carregarEstoque(supabase: ClienteSupabase): Promise<DadosEstoque> {
  const desde = new Date(Date.now() - DIAS_GIRO * 86400000).toISOString();
  const [produtos, categorias, saldos, variantes, movs, historico] = await Promise.all([
    supabase
      .from("produtos")
      .select("id, sku, nome, ativo, categoria_id, imagem_url, custo_aquisicao_centavos, frete_rateado_centavos, embalagem_centavos, outros_custos_centavos, preco_praticado_centavos")
      .order("nome")
      .then((r) => exigir(r, "produtos")),
    supabase.from("categorias").select("id, nome").eq("tipo", "produto").order("nome").then((r) => exigir(r, "categorias")),
    supabase.from("estoque_saldos").select("variante_id, produto_id, sku, tamanho, cor, estoque_minimo, saldo").then((r) => exigir(r, "estoque")),
    supabase.from("produto_variantes").select("id, ativo").then((r) => exigir(r, "variantes")),
    supabase.from("movimentacoes_estoque").select("variante_id, tipo, quantidade").gte("data", desde).then((r) => exigir(r, "movimentações")),
    supabase
      .from("movimentacoes_estoque")
      .select("id, data, tipo, quantidade, documento, observacao, custo_unitario_centavos, pedido_id, variante_id")
      .order("data", { ascending: false })
      .limit(80)
      .then((r) => exigir(r, "histórico de estoque")),
  ]);
  const cat = new Map(categorias.map((c) => [c.id, c.nome]));
  const ativo = new Map(variantes.map((v) => [v.id, v.ativo]));
  const fotos = await assinarFotos(supabase, produtos.map((p) => p.imagem_url));
  const { pecas, resumo } = montarPainelEstoque(
    produtos.map((p) => {
      const cd = custosDiretos({
        custoAquisicaoCentavos: p.custo_aquisicao_centavos === null ? null : Number(p.custo_aquisicao_centavos),
        freteRateadoCentavos: Number(p.frete_rateado_centavos),
        embalagemCentavos: Number(p.embalagem_centavos),
        outrosCustosCentavos: Number(p.outros_custos_centavos),
      });
      return {
        id: p.id,
        sku: p.sku,
        nome: p.nome,
        categoria: p.categoria_id ? (cat.get(p.categoria_id) ?? null) : null,
        foto: p.imagem_url ? (fotos.get(p.imagem_url) ?? null) : null,
        ativo: p.ativo,
        custoCentavos: cd === null ? null : cd.toNumber(),
        custoCompraCentavos: p.custo_aquisicao_centavos === null ? null : Number(p.custo_aquisicao_centavos),
        precoCentavos: p.preco_praticado_centavos === null ? null : Number(p.preco_praticado_centavos),
      };
    }),
    saldos
      .filter((s) => s.variante_id && s.produto_id)
      .map((s) => ({
        variante_id: s.variante_id!,
        produto_id: s.produto_id!,
        sku: s.sku ?? "",
        tamanho: s.tamanho,
        cor: s.cor,
        estoque_minimo: Number(s.estoque_minimo ?? 0),
        saldo: Number(s.saldo ?? 0),
        ativo: ativo.get(s.variante_id!) ?? true,
      })),
    movs.map((m) => ({ variante_id: m.variante_id, tipo: m.tipo as MovimentoEntrada["tipo"], quantidade: m.quantidade })),
  );

  const nomeProduto = new Map(produtos.map((p) => [p.id, p.nome]));
  const porVariante = new Map(saldos.map((s) => [s.variante_id, s]));
  return {
    pecas,
    resumo,
    categorias: categorias.map((c) => c.nome),
    historico: historico.map((h) => {
      const v = porVariante.get(h.variante_id);
      return {
        id: h.id,
        data: h.data,
        tipo: h.tipo as MovimentoEntrada["tipo"],
        quantidade: h.quantidade,
        documento: h.documento,
        observacao: h.observacao,
        custo_unitario_centavos: h.custo_unitario_centavos === null ? null : Number(h.custo_unitario_centavos),
        pedido_id: h.pedido_id,
        peca: v?.produto_id ? (nomeProduto.get(v.produto_id) ?? "Peça removida") : "Peça removida",
        variante: v ? rotuloVariante({ tamanho: v.tamanho, cor: v.cor, sku: v.sku ?? "" }) : "",
      };
    }),
  };
}
