import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarAnalise, type MetaMes } from "@/lib/dados/analise";
import { exigir } from "@/lib/dados/consultas";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { inicioDosDadosDoPainel, montarPainel } from "@/lib/relatorios/painel";
import { obterSessao } from "@/lib/supabase/sessao";
import { PainelDashboard } from "./painel";

export const metadata: Metadata = { title: "Dashboard" };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function PaginaDashboard({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const hoje = diaEmSaoPaulo(new Date());
  const mes = sp.mes && MES.test(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const { supabase } = await obterSessao();
  let props: { painel: ReturnType<typeof montarPainel>; hoje: string; meta: MetaMes | null };
  try {
    const [dados, clientes, tarefas, reajustes] = await Promise.all([
      carregarAnalise(supabase, { desde: inicioDosDadosDoPainel(mes, hoje) }),
      supabase.from("clientes").select("id, nome, data_nascimento, ativo").not("data_nascimento", "is", null).then((r) => exigir(r, "clientes")),
      supabase.from("tarefas").select("id, titulo, status, inicio, fim").neq("status", "feito").then((r) => exigir(r, "tarefas")),
      supabase
        .from("eventos_recalculo")
        .select("id", { count: "exact", head: true })
        .is("revisado_em", null)
        .then((r) => {
          if (r.error) exigir(r, "reajustes pendentes");
          return r.count ?? 0;
        }),
    ]);
    const painel = montarPainel({ ...dados, hoje: dados.hoje, mes, clientes, tarefas, reajustesPendentes: reajustes });
    const meta = dados.metas.find((m) => m.mes === mes) ?? null;
    props = { painel, hoje: dados.hoje, meta };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Dashboard" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelDashboard {...props} />;
}
