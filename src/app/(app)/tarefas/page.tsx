import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir, listarCategorias } from "@/lib/dados/consultas";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelTarefas, type DadosAutomaticos, type TarefaDoCalendario } from "./painel";

export const metadata: Metadata = { title: "Agenda" };

export default async function PaginaTarefas() {
  const { supabase } = await obterSessao();
  let tarefas: TarefaDoCalendario[];
  let categorias: LinhaCategoria[];
  let automaticos: DadosAutomaticos;
  try {
    const [t, c, contas, clientes, metas] = await Promise.all([
      supabase
        .from("tarefas")
        .select("id, titulo, descricao, categoria_id, inicio, fim, dia_inteiro, prioridade, status, recorrencia, origem, origem_id")
        .order("inicio")
        .limit(3000)
        .then((r) => exigir(r, "tarefas")),
      listarCategorias(supabase, "tarefa"),
      // Sem a migration 0010 não há contas a pagar: a agenda segue só com aniversários e metas.
      supabase.from("contas_pagar").select("id, descricao, valor_centavos, vencimento, pago_em").order("vencimento").limit(3000),
      supabase.from("clientes").select("id, nome, data_nascimento, ativo").not("data_nascimento", "is", null).then((r) => exigir(r, "clientes")),
      supabase.from("metas").select("mes, faturamento_centavos").then((r) => exigir(r, "metas")),
    ]);
    tarefas = t as TarefaDoCalendario[];
    categorias = c;
    automaticos = {
      contas: contas.error ? [] : contas.data.map((x) => ({ ...x, valor_centavos: Number(x.valor_centavos) })),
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
