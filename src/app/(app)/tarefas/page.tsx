import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir, listarCategorias } from "@/lib/dados/consultas";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import { normalizarConta } from "@/lib/despesas/contas";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelTarefas, type DadosAutomaticos, type TarefaDoCalendario } from "./painel";

export const metadata: Metadata = { title: "Agenda" };

export default async function PaginaTarefas() {
  const { supabase } = await obterSessao();
  let tarefas: TarefaDoCalendario[];
  let categorias: LinhaCategoria[];
  let automaticos: DadosAutomaticos;
  try {
    const [t, c, contas, pagamentos, clientes, metas] = await Promise.all([
      supabase
        .from("tarefas")
        .select("id, titulo, descricao, categoria_id, inicio, fim, dia_inteiro, prioridade, status, recorrencia, origem, origem_id")
        .order("inicio")
        .limit(3000)
        .then((r) => exigir(r, "tarefas")),
      listarCategorias(supabase, "tarefa"),
      // Sem a migration 0010 não há contas a pagar: a agenda segue só com aniversários e metas.
      // "*": com e sem pago_centavos (migration 0012). RLS: só as contas da dona.
      supabase.from("contas_pagar").select("*").order("vencimento").limit(3000),
      // Sem a migration 0012 não há pagamentos: os vencimentos continuam aparecendo.
      supabase.from("contas_pagamentos").select("id, conta_id, tipo, estorno_de, data, valor_centavos, forma").order("data").limit(5000),
      // Só o necessário da cliente: nome, aniversário e telefone (para o WhatsApp).
      supabase.from("clientes").select("id, nome, data_nascimento, ativo, telefone").not("data_nascimento", "is", null).then((r) => exigir(r, "clientes")),
      supabase.from("metas").select("mes, faturamento_centavos").then((r) => exigir(r, "metas")),
    ]);
    tarefas = t as TarefaDoCalendario[];
    categorias = c;
    automaticos = {
      contas: contas.error
        ? []
        : contas.data.map((x) => {
            const n = normalizarConta(x);
            return { id: n.id, descricao: n.descricao, valor_centavos: n.valor_centavos, vencimento: n.vencimento, pago_em: n.pago_em, pago_centavos: n.pago_centavos };
          }),
      pagamentos: pagamentos.error ? [] : pagamentos.data.map((p) => ({ ...p, tipo: p.tipo as "pagamento" | "estorno", valor_centavos: Number(p.valor_centavos) })),
      clientes,
      metas: metas.map((m) => ({ mes: m.mes.slice(0, 7), faturamentoCentavos: Number(m.faturamento_centavos) })),
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Agenda" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelTarefas tarefas={tarefas} categorias={categorias} automaticos={automaticos} />;
}
