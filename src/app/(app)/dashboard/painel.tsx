import { AlertTriangle, ArrowRight, BadgePercent, Cake, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, CircleDollarSign, PackagePlus, PackageX, Receipt, ShoppingBag, Shirt, Target, TrendingUp, UserPlus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BoasVindas, type PassoBoasVindas } from "@/components/comum/boas-vindas";
import { BarrasHorizontais, Colunas, Progresso } from "@/components/graficos/barras";
import { Cartao, CabecalhoCartao, CartaoKpi } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Explicacao } from "@/components/ui/explicacao";
import { Selo } from "@/components/ui/selo";
import type { MetaMes } from "@/lib/dados/analise";
import { formatarData, formatarMoeda, formatarNumero, formatarPercentual } from "@/lib/formatos";
import { EXPLICACOES } from "@/lib/relatorios/explicacoes";
import type { Painel } from "@/lib/relatorios/painel";
import { deslocarMes, nomeDoMes } from "@/lib/relatorios/periodo";
import type { ItemAgenda } from "@/lib/tarefas/automaticos";
import { EditarMeta } from "./meta";

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Variacao({ valor }: { valor: number | null }) {
  if (valor === null) return <>sem vendas no mês anterior</>;
  const cor = valor > 0 ? "text-status-dentro" : valor < 0 ? "text-status-prejuizo" : "";
  return (
    <>
      <span className={`font-semibold ${cor}`}>
        {valor > 0 ? "+" : ""}
        {formatarPercentual(valor, 1)}
      </span>{" "}
      vs. mês anterior
    </>
  );
}

function Alerta({ href, icone: Icone, texto, quantidade, tom }: { href: string; icone: typeof AlertTriangle; texto: ReactNode; quantidade: number; tom: "erro" | "alerta" | "neutro" }) {
  const cor = tom === "erro" ? "text-status-prejuizo" : tom === "alerta" ? "text-status-abaixo" : "text-texto-suave";
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-calculado">
        <Icone size={18} strokeWidth={1.7} className={`shrink-0 ${cor}`} aria-hidden />
        <span className="min-w-0 flex-1 text-sm text-texto">{texto}</span>
        <span className={`numeros font-serif text-lg font-semibold ${cor}`}>{quantidade}</span>
      </Link>
    </li>
  );
}

const ACOES_RAPIDAS = [
  { href: "/pdv", rotulo: "Nova venda", icone: ShoppingBag },
  { href: "/produtos/novo", rotulo: "Nova peça", icone: Shirt },
  { href: "/despesas?nova=1", rotulo: "Registrar despesa", icone: Receipt },
  { href: "/clientes?nova=1", rotulo: "Adicionar cliente", icone: UserPlus },
  {
    href: "/estoque?entrada=1",
    rotulo: "Entrada no estoque",
    icone: PackagePlus,
  },
] as const;

const ICONE_AGENDA = {
  tarefa: CalendarClock,
  conta: Receipt,
  aniversario: Cake,
  meta: Target,
} as const;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function rotuloDia(dia: string, hoje: string): string {
  if (dia < hoje) return "Atrasada";
  const d = new Date(`${dia}T12:00:00Z`);
  const amanha = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10) + 1)).toISOString().slice(0, 10);
  if (dia === hoje) return "Hoje";
  if (dia === amanha) return "Amanhã";
  return `${SEMANA[d.getUTCDay()]}, ${formatarData(dia).slice(0, 5)}`;
}

function Diferenca({ atual, anterior, formatar }: { atual: number; anterior: number; formatar: (v: number) => string }) {
  const d = atual - anterior;
  const cor = d > 0 ? "text-status-dentro" : d < 0 ? "text-status-prejuizo" : "";
  return (
    <>
      <span className={`font-semibold ${cor}`}>
        {d > 0 ? "+" : d < 0 ? "−" : ""}
        {formatar(Math.abs(d))}
      </span>{" "}
      vs. mês anterior
    </>
  );
}

interface Contas {
  quantidade: number;
  centavos: number;
}

export function PainelDashboard({
  painel: p,
  hoje,
  meta,
  saudacao,
  agenda,
  contasAtrasadas,
  contasVencendo,
  passos,
}: {
  painel: Painel;
  hoje: string;
  meta: MetaMes | null;
  saudacao: string;
  agenda: ItemAgenda[];
  contasAtrasadas: Contas;
  contasVencendo: Contas;
  passos: PassoBoasVindas[];
}) {
  const mesAtual = hoje.slice(0, 7);
  const proximo = deslocarMes(p.mes, 1);
  const g = p.progresso;
  const a = p.alertas;
  const totalAlertas = a.variantesRepor + a.variantesSemEstoque + a.reajustesPendentes + a.prejuizo + a.abaixoMargem + a.semPreco + a.tarefasAtrasadas.length + contasAtrasadas.quantidade + contasVencendo.quantidade;
  const semVendas = p.atual.pedidos === 0;
  const doMesAnterior = p.meses.find((m) => m.mes === p.mesAnterior);
  const ehMesAtual = p.mes === mesAtual;
  const seisMesesVazios = p.meses.every((m) => m.pedidos === 0);

  return (
    <>
      <CabecalhoPagina
        titulo="Início"
        descricao={`${saudacao}! ${ehMesAtual ? "Veja como a loja está neste mês." : `Você está vendo ${nomeDoMes(p.mes)}.`}`}
        acoes={
          <nav className="flex items-center gap-1 rounded-xl border border-linha bg-papel p-1" aria-label="Mês do Início">
            <Link href={`/dashboard?mes=${p.mesAnterior}`} className="flex size-10 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label={`Mês anterior (${nomeDoMes(p.mesAnterior)})`}>
              <ChevronLeft size={16} aria-hidden />
            </Link>
            <span className="min-w-36 flex-1 text-center text-sm font-semibold text-marrom">{maiuscula(nomeDoMes(p.mes))}</span>
            {p.mes < mesAtual ? (
              <Link href={proximo === mesAtual ? "/dashboard" : `/dashboard?mes=${proximo}`} className="flex size-10 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label={`Próximo mês (${nomeDoMes(proximo)})`}>
                <ChevronRight size={16} aria-hidden />
              </Link>
            ) : (
              <span className="flex size-10 items-center justify-center text-linha" aria-hidden>
                <ChevronRight size={16} />
              </span>
            )}
          </nav>
        }
      />

      <nav aria-label="Ações rápidas" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
        {ACOES_RAPIDAS.map(({ href, rotulo, icone: Icone }, i) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-12 shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
              i === 0 ? "border-marrom bg-marrom text-creme hover:opacity-90" : "border-linha bg-papel text-texto hover:border-caramelo"
            }`}
          >
            <Icone size={17} strokeWidth={1.8} aria-hidden />
            {rotulo}
          </Link>
        ))}
      </nav>

      <BoasVindas passos={passos} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <CartaoKpi
          rotulo="Faturamento"
          icone={CircleDollarSign}
          valor={formatarMoeda(p.atual.receita)}
          detalhe={
            <>
              <Variacao valor={p.variacaoReceita} />
              {p.atual.devolucoes > 0 && <span className="block">devoluções: {formatarMoeda(p.atual.devolucoes)}</span>}
            </>
          }
          explicacao={<Explicacao titulo="Faturamento" texto={EXPLICACOES.faturamento} />}
        />
        <CartaoKpi
          rotulo="Resultado do mês"
          tipo="estimado"
          icone={TrendingUp}
          valor={formatarMoeda(p.dre.resultado)}
          detalhe={doMesAnterior && doMesAnterior.pedidos > 0 ? <Diferenca atual={p.dre.resultado} anterior={doMesAnterior.resultado} formatar={formatarMoeda} /> : `já descontadas ${formatarMoeda(p.dre.despesas.total)} de despesas`}
          destaque={p.dre.resultado < 0 ? "alerta" : "normal"}
          explicacao={<Explicacao titulo="Resultado do mês" texto={EXPLICACOES.resultado} />}
        />
        <CartaoKpi
          rotulo="Vendas"
          icone={ShoppingBag}
          valor={formatarNumero(p.atual.pedidos)}
          detalhe={p.anterior.pedidos > 0 || p.atual.pedidos > 0 ? <Diferenca atual={p.atual.pedidos} anterior={p.anterior.pedidos} formatar={(v) => formatarNumero(v)} /> : "nenhuma venda ainda"}
          explicacao={<Explicacao titulo="Vendas" texto={EXPLICACOES.vendas} />}
        />
        <CartaoKpi
          rotulo="Ticket médio"
          icone={Receipt}
          valor={formatarMoeda(p.atual.ticketMedio)}
          detalhe={p.atual.ticketMedio !== null && p.anterior.ticketMedio ? <Variacao valor={p.atual.ticketMedio / p.anterior.ticketMedio - 1} /> : `${formatarNumero(p.atual.pecas)} peça(s) vendida(s)`}
          explicacao={<Explicacao titulo="Ticket médio" texto={EXPLICACOES.ticketMedio} />}
        />
        <div className="col-span-2 grid sm:col-span-1">
          <CartaoKpi
            rotulo="Quanto sobra das vendas"
            icone={BadgePercent}
            valor={formatarMoeda(p.atual.margemContribuicao)}
            detalhe={p.atual.mcPercentual === null ? "sem vendas" : `${formatarPercentual(p.atual.mcPercentual, 1)} do faturamento, antes das despesas`}
            destaque={p.atual.margemContribuicao < 0 ? "alerta" : "normal"}
            explicacao={<Explicacao titulo="Margem de contribuição" texto={EXPLICACOES.margemContribuicao} />}
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-texto-suave">
        Os números vêm das vendas registradas. <strong className="font-semibold">Estimado</strong> usa também o cadastro de despesas e custos; <strong className="font-semibold">projetado</strong> é o ritmo de hoje levado até o fim do mês.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Cartao className="lg:col-span-2">
          <CabecalhoCartao
            titulo="Meta e ponto de equilíbrio"
            descricao={`${g.diasDecorridos} de ${g.diasNoMes} dias${p.mes === mesAtual ? " (contando hoje)" : ""}`}
            acoes={<EditarMeta mes={p.mes} meta={meta} sugestaoCentavos={g.pontoEquilibrioCentavos} />}
          />
          <div className="grid gap-6 px-5 py-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center gap-1 text-xs font-medium text-texto-suave">
                Meta de faturamento <Explicacao titulo="Meta do mês" texto={EXPLICACOES.meta} />
              </div>
              {g.metaCentavos === null ? (
                <p className="mt-2 text-sm text-texto-suave">Nenhuma meta definida para este mês. Use “Definir meta” para acompanhar quanto falta.</p>
              ) : (
                <>
                  <p className="numeros mt-1 font-serif text-2xl font-semibold text-marrom">
                    {formatarPercentual(g.progressoMeta, 0)} <span className="text-sm font-normal text-texto-suave">de {formatarMoeda(g.metaCentavos)}</span>
                  </p>
                  <div className="mt-2">
                    <Progresso valor={g.progressoMeta ?? 0} marcador={p.mes === mesAtual ? g.projecaoCentavos / g.metaCentavos : null} rotulo="Progresso da meta" cor={(g.progressoMeta ?? 0) >= 1 ? "bg-status-dentro" : "bg-caramelo"} />
                  </div>
                  <ul className="mt-3 space-y-1 text-xs text-texto-suave">
                    <li>
                      Falta: <span className="numeros font-semibold text-texto">{formatarMoeda(g.faltaMetaCentavos)}</span>
                    </li>
                    {p.mes === mesAtual && (
                      <li>
                        Projetado para o fim do mês, no ritmo de hoje: <span className="numeros font-semibold text-texto">{formatarMoeda(g.projecaoCentavos)}</span> (traço na barra)
                      </li>
                    )}
                    {g.ritmoMetaDiaCentavos !== null && g.faltaMetaCentavos! > 0 && (
                      <li>
                        Precisa vender por dia: <span className="numeros font-semibold text-texto">{formatarMoeda(g.ritmoMetaDiaCentavos)}</span>
                      </li>
                    )}
                  </ul>
                </>
              )}
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-medium text-texto-suave">
                Ponto de equilíbrio <Selo tipo="estimado" /> <Explicacao titulo="Ponto de equilíbrio" texto={EXPLICACOES.pontoEquilibrio} />
              </div>
              {g.pontoEquilibrioCentavos === null ? (
                <p className="mt-2 text-sm text-texto-suave">
                  {p.mcUsada !== null && p.mcUsada <= 0 ? "A margem de contribuição está negativa: nenhum faturamento cobre as despesas assim." : "Ainda não há vendas para calcular a margem de contribuição."}
                </p>
              ) : (
                <>
                  <p className="numeros mt-1 font-serif text-2xl font-semibold text-marrom">{formatarMoeda(g.pontoEquilibrioCentavos)}</p>
                  <div className="mt-2">
                    <Progresso valor={g.progressoPE ?? 0} rotulo="Progresso até o ponto de equilíbrio" cor={(g.progressoPE ?? 0) >= 1 ? "bg-status-dentro" : "bg-status-abaixo"} />
                  </div>
                  <ul className="mt-3 space-y-1 text-xs text-texto-suave">
                    <li>
                      {g.faltaPECentavos === 0 ? (
                        "Despesas do mês cobertas."
                      ) : (
                        <>
                          Falta para cobrir as despesas: <span className="numeros font-semibold text-texto">{formatarMoeda(g.faltaPECentavos)}</span>
                        </>
                      )}
                    </li>
                    <li>
                      Margem usada: {formatarPercentual(p.mcUsada, 1)} ({p.fonteMC === "mes" ? "realizada no mês" : "média dos 3 meses anteriores"}) · despesas {formatarMoeda(p.dre.despesas.total)}
                    </li>
                  </ul>
                </>
              )}
            </div>
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao titulo="Alertas" descricao={totalAlertas === 0 ? "Nada pedindo atenção agora." : "Toque para resolver."} />
          {totalAlertas === 0 ? (
            <p className="flex items-center gap-2 px-5 py-4 text-sm text-texto-suave">
              <CheckCircle2 size={18} className="text-status-dentro" aria-hidden /> Tudo em ordem.
            </p>
          ) : (
            <ul className="space-y-0.5 p-2">
              {contasAtrasadas.quantidade > 0 && (
                <Alerta
                  href="/despesas"
                  icone={Receipt}
                  tom="erro"
                  quantidade={contasAtrasadas.quantidade}
                  texto={
                    <>
                      Contas atrasadas <span className="block text-xs text-texto-suave">{formatarMoeda(contasAtrasadas.centavos)} para pagar</span>
                    </>
                  }
                />
              )}
              {contasVencendo.quantidade > 0 && (
                <Alerta
                  href="/despesas"
                  icone={Receipt}
                  tom="alerta"
                  quantidade={contasVencendo.quantidade}
                  texto={
                    <>
                      Contas vencendo em até 3 dias <span className="block text-xs text-texto-suave">{formatarMoeda(contasVencendo.centavos)}</span>
                    </>
                  }
                />
              )}
              {a.variantesSemEstoque > 0 && <Alerta href="/estoque" icone={PackageX} tom="erro" quantidade={a.variantesSemEstoque} texto="Tamanhos/cores sem estoque" />}
              {a.variantesRepor > 0 && <Alerta href="/estoque" icone={ShoppingBag} tom="alerta" quantidade={a.variantesRepor} texto="Tamanhos/cores para repor" />}
              {a.reajustesPendentes > 0 && <Alerta href="/reajustes" icone={TrendingUp} tom="alerta" quantidade={a.reajustesPendentes} texto="Reajustes de preço para revisar" />}
              {a.prejuizo > 0 && <Alerta href="/produtos?status=prejuizo" icone={AlertTriangle} tom="erro" quantidade={a.prejuizo} texto="Peças com preço no prejuízo" />}
              {a.abaixoMargem > 0 && <Alerta href="/produtos?status=abaixo_margem" icone={AlertTriangle} tom="alerta" quantidade={a.abaixoMargem} texto="Peças abaixo da margem desejada" />}
              {a.semPreco > 0 && <Alerta href="/produtos?status=dados_insuficientes" icone={AlertTriangle} tom="neutro" quantidade={a.semPreco} texto="Peças sem custo ou preço" />}
              {a.tarefasAtrasadas.length > 0 && <Alerta href="/tarefas" icone={CalendarClock} tom="alerta" quantidade={a.tarefasAtrasadas.length} texto="Tarefas atrasadas" />}
            </ul>
          )}
        </Cartao>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Cartao className="lg:col-span-2">
          <CabecalhoCartao titulo="Vendas por dia" descricao={semVendas ? undefined : "Faturamento de cada dia (barra) e resultado estimado (traço)."} />
          {semVendas ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="text-sm text-texto-suave">{ehMesAtual ? "Nenhuma venda neste mês ainda." : "Nenhuma venda registrada neste mês."}</p>
              {ehMesAtual && (
                <Link href="/pdv" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-marrom px-4 text-sm font-semibold text-creme hover:opacity-90">
                  <ShoppingBag size={16} aria-hidden /> Registrar venda
                </Link>
              )}
            </div>
          ) : (
            <Colunas
              legenda={["Faturamento", "Resultado da venda (após rateio)"]}
              formatar={formatarMoeda}
              colunas={p.dias.map((d, k) => ({
                chave: d.dia,
                rotulo: k === 0 || (k + 1) % 5 === 0 ? d.dia.slice(8) : "",
                titulo: `${formatarData(d.dia)}: ${formatarMoeda(d.receita)} em ${d.pedidos} pedido(s), resultado ${formatarMoeda(d.resultado)}`,
                valor: d.receita,
                secundario: d.pedidos > 0 ? d.resultado : undefined,
              }))}
            />
          )}
        </Cartao>

        <Cartao>
          <CabecalhoCartao
            titulo="Próximos dias"
            descricao="Tarefas, contas e aniversários da semana"
            acoes={
              <Link href="/tarefas" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-marrom underline-offset-4 hover:underline">
                Agenda <ArrowRight size={13} aria-hidden />
              </Link>
            }
          />
          {agenda.length === 0 ? (
            <div className="px-5 py-4 text-sm text-texto-suave">
              Nada marcado para os próximos 7 dias.{" "}
              <Link href="/tarefas" className="font-semibold text-marrom underline-offset-4 hover:underline">
                Criar tarefa
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-linha">
              {agenda.slice(0, 8).map((x) => {
                const Icone = ICONE_AGENDA[x.tipo];
                const cor = x.tom === "erro" ? "text-status-prejuizo" : x.tom === "alerta" ? "text-status-abaixo" : "text-texto-suave";
                const ehHoje = x.dia === hoje;
                return (
                  <li key={x.id}>
                    <Link href={x.href} className={`flex items-center gap-3 px-4 py-2.5 hover:bg-calculado ${ehHoje ? "bg-creme/50" : ""}`}>
                      <Icone size={17} strokeWidth={1.7} className={`shrink-0 ${cor}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-texto">{x.titulo}</span>
                        {x.detalhe && <span className="block truncate text-xs text-texto-suave">{x.detalhe}</span>}
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${x.dia < hoje ? "text-status-prejuizo" : ehHoje ? "text-marrom" : "text-texto-suave"}`}>{rotuloDia(x.dia, hoje)}</span>
                    </Link>
                  </li>
                );
              })}
              {agenda.length > 8 && (
                <li className="px-4 py-2 text-xs text-texto-suave">
                  e mais {agenda.length - 8} na{" "}
                  <Link href="/tarefas" className="font-semibold text-marrom underline-offset-4 hover:underline">
                    agenda
                  </Link>
                </li>
              )}
            </ul>
          )}
        </Cartao>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao>
          <CabecalhoCartao titulo="Últimos 6 meses" descricao={seisMesesVazios ? undefined : "Faturamento (barra) e resultado do mês (traço)."} />
          {seisMesesVazios ? (
            <p className="px-5 py-4 text-sm text-texto-suave">A evolução aparece aqui depois das primeiras vendas.</p>
          ) : (
            <Colunas
              legenda={["Faturamento", "Resultado"]}
              formatar={formatarMoeda}
              colunas={p.meses.map((m) =>
                m.pedidos === 0
                  ? {
                      chave: m.mes,
                      rotulo: nomeDoMes(m.mes, true),
                      titulo: `${maiuscula(nomeDoMes(m.mes))}: nenhuma venda registrada`,
                      valor: 0,
                    }
                  : {
                      chave: m.mes,
                      rotulo: nomeDoMes(m.mes, true),
                      titulo: `${maiuscula(nomeDoMes(m.mes))}: ${formatarMoeda(m.receita)}, resultado ${formatarMoeda(m.resultado)}`,
                      valor: m.receita,
                      secundario: m.resultado,
                    },
              )}
            />
          )}
        </Cartao>

        <Cartao>
          <CabecalhoCartao
            titulo="Despesas do mês"
            descricao={
              <span className="flex items-center gap-1.5">
                Por categoria, do cadastro <Selo tipo="estimado" />
              </span>
            }
          />
          {p.dre.despesas.porCategoria.length === 0 ? (
            <div className="px-5 py-4 text-sm text-texto-suave">
              Nenhuma despesa cadastrada.{" "}
              <Link href="/despesas" className="font-semibold text-marrom underline-offset-4 hover:underline">
                Cadastrar
              </Link>
            </div>
          ) : (
            <BarrasHorizontais
              formatar={formatarMoeda}
              cor="bg-status-abaixo"
              itens={p.dre.despesas.porCategoria.map((x) => ({
                chave: x.categoria,
                rotulo: x.categoria,
                valor: x.centavos,
                href: "/despesas",
              }))}
            />
          )}
        </Cartao>

        {semVendas ? (
          <Cartao className="md:col-span-2 xl:col-span-1">
            <CabecalhoCartao titulo="Vendas em detalhe" />
            <p className="px-5 py-4 text-sm text-texto-suave">Com vendas no mês, aqui aparecem as formas de pagamento, os canais, as peças mais vendidas e as mais lucrativas.</p>
          </Cartao>
        ) : (
          <>
            <Cartao>
              <CabecalhoCartao titulo="Por forma de pagamento" descricao="Faturamento do mês" />
              <BarrasHorizontais
                formatar={formatarMoeda}
                itens={p.porForma.map((x) => ({
                  chave: x.chave,
                  rotulo: x.nome,
                  valor: x.receita,
                  detalhe: `${x.pedidos} pedido(s) · taxas ${formatarMoeda(x.taxas)}`,
                }))}
              />
            </Cartao>
            {p.porCanal.length > 1 && (
              <Cartao>
                <CabecalhoCartao titulo="Por canal de venda" descricao="Faturamento do mês" />
                <BarrasHorizontais
                  formatar={formatarMoeda}
                  itens={p.porCanal.map((x) => ({
                    chave: x.chave,
                    rotulo: x.nome,
                    valor: x.receita,
                    detalhe: `${x.pedidos} pedido(s) · sobra ${formatarPercentual(x.mcPercentual, 1)}`,
                  }))}
                />
              </Cartao>
            )}
            <Cartao>
              <CabecalhoCartao titulo="Mais vendidas" descricao="Peças vendidas no mês" />
              <BarrasHorizontais
                formatar={(v) => `${formatarNumero(v)} pç`}
                itens={p.maisVendidos.map((x) => ({
                  chave: x.chave,
                  rotulo: x.nome,
                  valor: x.pecas,
                  detalhe: `${formatarMoeda(x.receita)} faturados`,
                }))}
              />
            </Cartao>
            <Cartao>
              <CabecalhoCartao titulo="Mais lucrativas" descricao="Resultado das vendas do mês, depois do rateio" />
              <BarrasHorizontais
                formatar={formatarMoeda}
                cor="bg-status-dentro"
                itens={[...p.maisLucrativos, ...p.menosLucrativos].map((x) => ({
                  chave: x.chave,
                  rotulo: x.nome,
                  valor: x.resultado,
                  detalhe: `margem ${formatarPercentual(x.resultadoPercentual, 1)} · ${x.pecas} pç`,
                }))}
              />
            </Cartao>
          </>
        )}

        <Cartao>
          <CabecalhoCartao
            titulo="Peças paradas"
            descricao={
              <span className="flex items-center gap-1">
                Com estoque e sem venda há 60 dias ou mais
                {p.valorParadoCentavos > 0 ? ` · ${formatarMoeda(p.valorParadoCentavos)} em custo` : ""} <Explicacao titulo="Giro e peças paradas" texto={EXPLICACOES.giro} />
              </span>
            }
          />
          <BarrasHorizontais
            formatar={formatarMoeda}
            cor="bg-status-abaixo"
            vazio="Nenhuma peça parada. Ótimo giro!"
            itens={p.paradas.map((x) => ({
              chave: x.id,
              rotulo: x.nome,
              valor: x.valorParadoCentavos,
              href: "/relatorios?aba=giro",
              detalhe: `${x.saldo} pç · ${x.diasParado} dias sem vender${x.promocao ? ` · promoção até ${formatarPercentual(x.promocao.percentual, 0)} sem prejuízo` : ""}`,
            }))}
          />
        </Cartao>
      </div>
    </>
  );
}
