import type { Metadata } from "next";
import Link from "next/link";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Selo } from "@/components/ui/selo";
import { carregarAnalise, type DadosAnalise } from "@/lib/dados/analise";
import { pagoPorMes } from "@/lib/despesas/contas";
import { diaEmSaoPaulo } from "@/lib/pdv/periodo";
import { deslocarMes } from "@/lib/relatorios/periodo";
import { ehPeriodo, intervaloDoPeriodo, PERIODOS_RELATORIO, type PeriodoRelatorio } from "@/lib/relatorios/periodos";
import { obterSessao } from "@/lib/supabase/sessao";
import { AbaABC, AbaDRE, AbaGiro, AbaVendas, AGRUPAMENTOS, DIAS_GIRO, type Agrupamento } from "./abas";

export const metadata: Metadata = { title: "Relatórios" };

const ABAS = [
  { id: "vendas", rotulo: "Vendas" },
  { id: "abc", rotulo: "Curva ABC" },
  { id: "dre", rotulo: "DRE mensal" },
  { id: "giro", rotulo: "Giro de estoque" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

interface FiltrosRelatorio {
  aba: Aba;
  periodo: PeriodoRelatorio;
  por: Agrupamento;
  base: "faturamento" | "lucro";
  dias: (typeof DIAS_GIRO)[number];
  /** DRE: mostra as despesas por categoria. */
  detalhe: boolean;
}

/** Monta o link mantendo os outros filtros. */
function linkRelatorio(f: FiltrosRelatorio, mudar: Partial<FiltrosRelatorio>) {
  const n = { ...f, ...mudar };
  const p = new URLSearchParams({ aba: n.aba });
  if (n.aba === "vendas" || n.aba === "abc") p.set("periodo", n.periodo);
  if (n.aba === "vendas") p.set("por", n.por);
  if (n.aba === "abc") p.set("base", n.base);
  if (n.aba === "giro") p.set("dias", String(n.dias));
  if (n.aba === "dre" && n.detalhe) p.set("detalhe", "1");
  return `/relatorios?${p.toString()}`;
}

function Chip({ href, ativo, children }: { href: string; ativo: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={ativo ? "page" : undefined} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${ativo ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel text-texto hover:border-caramelo"}`}>
      {children}
    </Link>
  );
}

export default async function PaginaRelatorios({ searchParams }: { searchParams: Promise<{ aba?: string; periodo?: string; por?: string; base?: string; dias?: string; detalhe?: string }> }) {
  const sp = await searchParams;
  const f: FiltrosRelatorio = {
    aba: ABAS.find((a) => a.id === sp.aba)?.id ?? "vendas",
    periodo: ehPeriodo(sp.periodo) ? sp.periodo : "mes",
    por: AGRUPAMENTOS.find((a) => a.valor === sp.por)?.valor ?? "dia",
    base: sp.base === "lucro" ? "lucro" : "faturamento",
    dias: DIAS_GIRO.find((d) => String(d) === sp.dias) ?? 90,
    detalhe: sp.detalhe === "1",
  };
  const hoje = diaEmSaoPaulo(new Date());
  const intervalo = intervaloDoPeriodo(f.periodo, hoje);
  const t = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) - (f.dias - 1) * 86400000;
  const inicioGiro = new Date(t).toISOString().slice(0, 10);
  const desde = f.aba === "dre" ? `${deslocarMes(hoje.slice(0, 7), -11)}-01` : f.aba === "giro" ? inicioGiro : intervalo.de;

  const { supabase } = await obterSessao();
  let dados: DadosAnalise;
  let pagoNoMes: Record<string, number> | null = null;
  try {
    const [d, contas] = await Promise.all([
      carregarAnalise(supabase, { desde }),
      // Caixa (DRE): saídas pela data efetiva de cada pagamento (migration 0012), estornos descontados.
      f.aba === "dre" ? supabase.from("contas_pagamentos").select("data, valor_centavos, tipo").gte("data", desde).limit(5000) : null,
    ]);
    dados = d;
    if (contas && !contas.error) {
      pagoNoMes = pagoPorMes(contas.data.map((p) => ({ data: p.data, valor_centavos: Number(p.valor_centavos), tipo: p.tipo as "pagamento" | "estorno" })));
    } else if (contas) {
      // Banco sem a 0012: conta paga inteira no dia marcado (como antes). Sem a 0010, a linha não aparece.
      const antigas = await supabase.from("contas_pagar").select("valor_centavos, pago_em").gte("pago_em", desde);
      if (!antigas.error) pagoNoMes = pagoPorMes(antigas.data.map((c) => ({ data: c.pago_em!, valor_centavos: Number(c.valor_centavos), tipo: "pagamento" as const })));
    }
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Relatórios" />
        <FalhaCarregamento erro={e} />
      </>
    );
  }

  return (
    <>
      <CabecalhoPagina
        titulo="Relatórios"
        descricao={
          <span className="flex flex-wrap items-center gap-2">
            Calculados com as vendas registradas (valores gravados em cada venda) <Selo tipo="realizado" /> Baixe qualquer tabela em CSV para abrir no Excel.
          </span>
        }
      />
      <nav className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1" aria-label="Relatórios">
        {ABAS.map((a) => (
          <Link
            key={a.id}
            href={linkRelatorio(f, { aba: a.id })}
            aria-current={f.aba === a.id ? "page" : undefined}
            className={`shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold transition ${f.aba === a.id ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel text-texto hover:border-caramelo"}`}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {(f.aba === "vendas" || f.aba === "abc") && (
        <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Período">
          {PERIODOS_RELATORIO.map((p) => (
            <Chip key={p.valor} href={linkRelatorio(f, { periodo: p.valor })} ativo={f.periodo === p.valor}>
              {p.rotulo}
            </Chip>
          ))}
        </div>
      )}
      {f.aba === "giro" && (
        <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Período do giro">
          {DIAS_GIRO.map((d) => (
            <Chip key={d} href={linkRelatorio(f, { dias: d })} ativo={f.dias === d}>
              Últimos {d} dias
            </Chip>
          ))}
        </div>
      )}

      {f.aba === "vendas" && <AbaVendas dados={dados} de={intervalo.de} ate={intervalo.ate} por={f.por} links={AGRUPAMENTOS.map((a) => ({ ...a, href: linkRelatorio(f, { por: a.valor }), ativo: f.por === a.valor }))} periodo={f.periodo} />}
      {f.aba === "abc" && <AbaABC dados={dados} de={intervalo.de} ate={intervalo.ate} base={f.base} links={{ faturamento: linkRelatorio(f, { base: "faturamento" }), lucro: linkRelatorio(f, { base: "lucro" }) }} periodo={f.periodo} />}
      {f.aba === "dre" && <AbaDRE dados={dados} hoje={hoje} pagoNoMes={pagoNoMes} detalhe={f.detalhe} linkDetalhe={linkRelatorio(f, { detalhe: !f.detalhe })} />}
      {f.aba === "giro" && <AbaGiro dados={dados} de={inicioGiro} hoje={hoje} dias={f.dias} />}
    </>
  );
}
