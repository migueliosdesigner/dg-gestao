import type { Metadata } from "next";
import type { PassoBoasVindas } from "@/components/comum/boas-vindas";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { carregarAnalise, carregarExtrasPainel, carregarInicio, type MetaMes } from "@/lib/dados/analise";
import { formatarMoeda } from "@/lib/formatos";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { carregarExtrasGraficos } from "@/lib/dados/graficos";
import { montarGraficos } from "@/lib/relatorios/graficos";
import { inicioDosDadosDoPainel, montarPainel } from "@/lib/relatorios/painel";
import { obterSessao } from "@/lib/supabase/sessao";
import { restanteConta } from "@/lib/despesas/contas";
import { agendaProxima, type ItemAgenda } from "@/lib/tarefas/automaticos";
import { PainelDashboard } from "./painel";

export const metadata: Metadata = { title: "Início" };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIAS_AGENDA = 7;

function saudacao(agora: Date): string {
  const hora = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(agora));
  return hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
}

function somarDias(dia: string, n: number) {
  return new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);
}

export default async function PaginaDashboard({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const agora = new Date();
  const hoje = diaEmSaoPaulo(agora);
  const mes = sp.mes && MES.test(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const { supabase } = await obterSessao();
  let props: {
    painel: ReturnType<typeof montarPainel>;
    graficos: ReturnType<typeof montarGraficos>;
    conferencia: Record<string, { quantidade: number; centavos: number }>;
    hoje: string;
    meta: MetaMes | null;
    agenda: ItemAgenda[];
    contasAtrasadas: { quantidade: number; centavos: number };
    contasVencendo: { quantidade: number; centavos: number };
    passos: PassoBoasVindas[];
  };
  try {
    const [dados, extras, inicio] = await Promise.all([
      carregarAnalise(supabase, { desde: inicioDosDadosDoPainel(mes, hoje) }),
      carregarExtrasPainel(supabase),
      carregarInicio(supabase, somarDias(hoje, DIAS_AGENDA - 1)),
    ]);
    const painel = montarPainel({ ...dados, ...extras, hoje: dados.hoje, mes });
    const [extrasGraficos, conf] = await Promise.all([
      carregarExtrasGraficos(supabase, mes, dados.pedidos),
      // Conferência automática (migration 0011). Sem a migration, o painel segue sem esses alertas.
      supabase.rpc("conferir_integridade"),
    ]);
    const conferencia = Object.fromEntries((conf.error ? [] : ((conf.data ?? []) as unknown as { codigo: string; quantidade: number; valor_centavos: number }[])).map((r) => [r.codigo, { quantidade: Number(r.quantidade), centavos: Number(r.valor_centavos) }]));
    const graficos = montarGraficos({
      mes,
      hoje: dados.hoje,
      pedidos: dados.pedidos,
      despesas: dados.despesas,
      metas: dados.metas,
      categoriaDoProduto: new Map(dados.produtos.map((x) => [x.id, x.categoria])),
      tamanhoDaVariante: new Map(dados.variantes.map((v) => [v.id, v.tamanho])),
      ...extrasGraficos,
    });
    const meta = dados.metas.find((m) => m.mes === mes) ?? null;
    const agenda = agendaProxima({ hoje: dados.hoje, dias: DIAS_AGENDA, tarefas: extras.tarefas, contas: inicio.contas, clientes: extras.clientes, metas: dados.metas, moeda: formatarMoeda });
    const em3 = somarDias(dados.hoje, 3);
    // Só o saldo que falta (parcial não conta o já pago de novo).
    const soma = (l: { valor_centavos: number; pago_centavos: number }[]) => ({ quantidade: l.length, centavos: l.reduce((t, c) => t + restanteConta(c), 0) });
    props = {
      painel,
      graficos,
      conferencia,
      hoje: dados.hoje,
      meta,
      agenda,
      contasAtrasadas: soma(inicio.contas.filter((c) => c.vencimento < dados.hoje)),
      contasVencendo: soma(inicio.contas.filter((c) => c.vencimento >= dados.hoje && c.vencimento <= em3)),
      passos: [
        { id: "taxas", titulo: "Conferir as taxas da maquininha", href: "/taxas", feito: null },
        { id: "margem", titulo: "Definir sua margem e o imposto", href: "/configuracoes", feito: null },
        { id: "peca", titulo: "Cadastrar a primeira peça", href: "/produtos/novo", feito: dados.produtos.length > 0 },
        { id: "estoque", titulo: "Dar entrada no estoque", href: "/estoque?entrada=1", feito: dados.variantes.some((v) => v.saldo > 0) },
        { id: "despesas", titulo: "Cadastrar as despesas fixas", href: "/despesas", feito: dados.despesas.length > 0 },
        { id: "cliente", titulo: "Cadastrar uma cliente", href: "/clientes?nova=1", feito: inicio.totalClientes > 0 },
        { id: "venda", titulo: "Registrar a primeira venda", href: "/pdv", feito: Object.keys(dados.ultimaVenda).length > 0 || dados.pedidos.length > 0 },
      ],
    };
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Início" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  return <PainelDashboard {...props} saudacao={saudacao(agora)} />;
}
