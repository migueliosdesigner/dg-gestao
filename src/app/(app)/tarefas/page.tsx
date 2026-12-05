import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir, listarCategorias } from "@/lib/dados/consultas";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelTarefas, type TarefaDoCalendario } from "./painel";

export const metadata: Metadata = { title: "Tarefas" };

export default async function PaginaTarefas() {
  const { supabase } = await obterSessao();
  let tarefas: TarefaDoCalendario[];
  let categorias: LinhaCategoria[];
  try {
    const [t, c] = await Promise.all([
      supabase
        .from("tarefas")
        .select("id, titulo, descricao, categoria_id, inicio, fim, dia_inteiro, prioridade, status, recorrencia, origem, origem_id")
        .order("inicio")
        .limit(3000)
        .then((r) => exigir(r, "tarefas")),
      listarCategorias(supabase, "tarefa"),
    ]);
    tarefas = t as TarefaDoCalendario[];
    categorias = c;
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Tarefas" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelTarefas tarefas={tarefas} categorias={categorias} />;
}
