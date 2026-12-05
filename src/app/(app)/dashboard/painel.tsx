import { AlertTriangle, BadgePercent, Cake, CalendarClock, ChevronLeft, ChevronRight, CircleDollarSign, PackageX, Receipt, ShoppingBag, Shirt, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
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

export function PainelDashboard({ painel: p, hoje, meta }: { painel: Painel; hoje: string; meta: MetaMes | null }) {
  const mesAtual = hoje.slice(0, 7);
  const proximo = deslocarMes(p.mes, 1);
  const g = p.progresso;
  const a = p.alertas;
  const totalAlertas = a.variantesRepor + a.variantesSemEstoque + a.reajustesPendentes + a.prejuizo + a.abaixoMargem + a.semPreco + a.tarefasAtrasadas.length + a.aniversariantes.length;
  const semVendas = p.atual.pedidos === 0;

  return (
    <>
      <CabecalhoPagina
        titulo="Dashboard"
        descricao={
          <span className="flex flex-wrap items-center gap-2">
            Vendas registradas no sistema <Selo tipo="realizado" /> e cadastro de despesas e produtos <Selo tipo="estimado" />
          </span>
        }
        acoes={
          <nav className="flex items-center gap-1 rounded-xl border border-linha bg-papel p-1" aria-label="Mês do dashboard">
            <Link href={`/dashboard?mes=${p.mesAnterior}`} className="rounded-lg p-2 text-texto-suave hover:bg-creme" aria-label={`Mês anterior (${nomeDoMes(p.mesAnterior)})`}>
              <ChevronLeft size={16} aria-hidden />
            </Link>
            <span className="min-w-36 text-center text-sm font-semibold text-marrom">{maiuscula(nomeDoMes(p.mes))}</span>
            {p.mes < mesAtual ? (
              <Link href={proximo === mesAtual ? "/dashboard" : `/dashboard?mes=${proximo}`} className="rounded-lg p-2 text-texto-suave hover:bg-creme" aria-label={`Próximo mês (${nomeDoMes(proximo)})`}>
                <ChevronRight size={16} aria-hidden />
              </Link>
            ) : (
              <span className="p-2 text-linha" aria-hidden>
                <ChevronRight size={16} />
              </span>
            )}
          </nav>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <CartaoKpi
          rotulo="Faturamento"
          tipo="realizado"
          icone={CircleDollarSign}
          valor={formatarMoeda(p.atual.receita)}
          detalhe={<Variacao valor={p.variacaoReceita} />}
          explicacao={<Explicacao titulo="Faturamento" texto={EXPLICACOES.faturamento} />}
        />
        <CartaoKpi
          rotulo="Margem de contribuição"
          tipo="realizado"
          icone={BadgePercent}
          valor={formatarMoeda(p.atual.margemContribuicao)}
          detalhe={p.atual.mcPercentual === null ? "sem vendas" : `${formatarPercentual(p.atual.mcPercentual, 1)} do faturamento`}
          destaque={p.atual.margemContribuicao < 0 ? "alerta" : "normal"}
          explicacao={<Explicacao titulo="Margem de contribuição" texto={EXPLICACOES.margemContribuicao} />}
        />
        <CartaoKpi
          rotulo="Resultado do mês"
          tipo="estimado"
          icone={TrendingUp}
          valor={formatarMoeda(p.dre.resultado)}
          detalhe={`margem − ${formatarMoeda(p.dre.despesas.total)} de despesas`}
          destaque={p.dre.resultado < 0 ? "alerta" : "normal"}
          explicacao={<Explicacao titulo="Resultado do mês" texto={EXPLICACOES.resultado} />}
        />
        <CartaoKpi
          rotulo="Ticket médio"
          tipo="realizado"
          icone={Receipt}
          valor={formatarMoeda(p.atual.ticketMedio)}
          detalhe={`${formatarNumero(p.atual.pedidos)} pedido(s)`}
          explicacao={<Explicacao titulo="Ticket médio" texto={EXPLICACOES.ticketMedio} />}
        />
        <CartaoKpi
          rotulo="Peças vendidas"
          tipo="realizado"
          icone={Shirt}
          valor={formatarNumero(p.atual.pecas)}
          detalhe={p.atual.pecasPorPedido === null ? "—" : `${formatarNumero(p.atual.pecasPorPedido, 1)} por pedido`}
          explicacao={<Explicacao titulo="Peças vendidas" texto={EXPLICACOES.pecas} />}
        />
      </div>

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
                <p className="mt-2 text-sm text-texto-suave">Nenhuma meta definida para este mês.</p>
              ) : (
                <>
                  <p className="numeros mt-1 font-serif text-2xl font-semibold text-marrom">
                    {formatarPercentual(g.progressoMeta, 0)} <span className="text-sm font-normal text-texto-suave">de {formatarMoeda(g.metaCentavos)}</span>
                  </p>
                  <div className="mt-2">
                    <Progresso valor={g.progressoMeta ?? 0} marcador={p.mes === mesAtual ? g.projecaoCentavos / g.metaCentavos : null} rotulo="Progresso da meta" cor={(g.progressoMeta ?? 0) >= 1 ? "bg-status-dentro" : "bg-caramelo"} />
                  </div>
                  <ul className="mt-3 space-y-1 text-xs text-texto-suave">
                    <li>Falta: <span className="numeros font-semibold text-texto">{formatarMoeda(g.faltaMetaCentavos)}</span></li>
                    {p.mes === mesAtual && <li>Projeção para o fim do mês: <span className="numeros font-semibold text-texto">{formatarMoeda(g.projecaoCentavos)}</span> (traço no gráfico)</li>}
                    {g.ritmoMetaDiaCentavos !== null && g.faltaMetaCentavos! > 0 && <li>Precisa vender por dia: <span className="numeros font-semibold text-texto">{formatarMoeda(g.ritmoMetaDiaCentavos)}</span></li>}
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
                    <li>{g.faltaPECentavos === 0 ? "Despesas do mês cobertas." : <>Falta para cobrir as despesas: <span className="numeros font-semibold text-texto">{formatarMoeda(g.faltaPECentavos)}</span></>}</li>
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
          <CabecalhoCartao titulo="Alertas" descricao={totalAlertas === 0 ? "Nada pedindo atenção agora." : "Clique para resolver."} />
          <ul className="space-y-0.5 p-2">
            {a.variantesSemEstoque > 0 && <Alerta href="/estoque" icone={PackageX} tom="erro" quantidade={a.variantesSemEstoque} texto="Tamanhos/cores sem estoque" />}
            {a.variantesRepor > 0 && <Alerta href="/estoque" icone={ShoppingBag} tom="alerta" quantidade={a.variantesRepor} texto="Tamanhos/cores para repor" />}
            {a.reajustesPendentes > 0 && <Alerta href="/reajustes" icone={TrendingUp} tom="alerta" quantidade={a.reajustesPendentes} texto="Relatórios de reajuste para revisar" />}
            {a.prejuizo > 0 && <Alerta href="/produtos?status=prejuizo" icone={AlertTriangle} tom="erro" quantidade={a.prejuizo} texto="Produtos com preço em prejuízo" />}
            {a.abaixoMargem > 0 && <Alerta href="/produtos?status=abaixo_margem" icone={AlertTriangle} tom="alerta" quantidade={a.abaixoMargem} texto="Produtos abaixo da margem desejada" />}
            {a.semPreco > 0 && <Alerta href="/produtos?status=dados_insuficientes" icone={AlertTriangle} tom="neutro" quantidade={a.semPreco} texto="Produtos sem custo ou preço" />}
            {a.tarefasAtrasadas.length > 0 && <Alerta href="/tarefas" icone={CalendarClock} tom="alerta" quantidade={a.tarefasAtrasadas.length} texto="Tarefas atrasadas" />}
            {a.aniversariantes.length > 0 && (
              <Alerta
                href="/clientes"
                icone={Cake}
                tom="neutro"
                quantidade={a.aniversariantes.length}
                texto={
                  <>
                    Aniversários em 7 dias
                    <span className="block truncate text-xs text-texto-suave">{a.aniversariantes.map((x) => `${x.nome.split(" ")[0]} (${x.emDias === 0 ? "hoje" : formatarData(x.dia).slice(0, 5)})`).join(", ")}</span>
                  </>
                }
              />
            )}
          </ul>
        </Cartao>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Cartao className="lg:col-span-2">
          <CabecalhoCartao titulo="Vendas por dia" descricao={semVendas ? "Nenhuma venda concluída neste mês." : "Faturamento de cada dia (barra) e resultado estimado (traço)."} />
          {!semVendas && (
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
          <CabecalhoCartao titulo="Últimos 6 meses" descricao="Faturamento (barra) e resultado do mês (traço). Meses sem vendas registradas ficam em branco." />
          <Colunas
            legenda={["Faturamento", "Resultado"]}
            formatar={formatarMoeda}
            colunas={p.meses.map((m) =>
              m.pedidos === 0
                ? { chave: m.mes, rotulo: nomeDoMes(m.mes, true), titulo: `${maiuscula(nomeDoMes(m.mes))}: nenhuma venda registrada`, valor: 0 }
                : { chave: m.mes, rotulo: nomeDoMes(m.mes, true), titulo: `${maiuscula(nomeDoMes(m.mes))}: ${formatarMoeda(m.receita)}, resultado ${formatarMoeda(m.resultado)}`, valor: m.receita, secundario: m.resultado },
            )}
          />
        </Cartao>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Cartao>
          <CabecalhoCartao titulo="Por forma de pagamento" descricao="Faturamento do mês" />
          <BarrasHorizontais formatar={formatarMoeda} itens={p.porForma.map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.receita, detalhe: `${x.pedidos} pedido(s) · taxas ${formatarMoeda(x.taxas)}` }))} />
        </Cartao>
        <Cartao>
          <CabecalhoCartao titulo="Por canal de venda" descricao="Faturamento do mês" />
          <BarrasHorizontais formatar={formatarMoeda} itens={p.porCanal.map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.receita, detalhe: `${x.pedidos} pedido(s) · margem ${formatarPercentual(x.mcPercentual, 1)}` }))} />
        </Cartao>
        <Cartao>
          <CabecalhoCartao titulo="Despesas do mês" descricao={<span className="flex items-center gap-1.5">Por categoria, do cadastro <Selo tipo="estimado" /></span>} />
          <BarrasHorizontais formatar={formatarMoeda} cor="bg-status-abaixo" vazio="Nenhuma despesa cadastrada." itens={p.dre.despesas.porCategoria.map((x) => ({ chave: x.categoria, rotulo: x.categoria, valor: x.centavos, href: "/despesas" }))} />
        </Cartao>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Cartao>
          <CabecalhoCartao titulo="Mais vendidos" descricao="Peças vendidas no mês" />
          <BarrasHorizontais formatar={(v) => `${formatarNumero(v)} pç`} itens={p.maisVendidos.map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.pecas, detalhe: `${formatarMoeda(x.receita)} faturados` }))} />
        </Cartao>
        <Cartao>
          <CabecalhoCartao titulo="Mais lucrativos" descricao="Resultado das vendas do mês, depois do rateio" />
          <BarrasHorizontais
            formatar={formatarMoeda}
            cor="bg-status-dentro"
            itens={[...p.maisLucrativos, ...p.menosLucrativos].map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.resultado, detalhe: `margem ${formatarPercentual(x.resultadoPercentual, 1)} · ${x.pecas} pç` }))}
          />
        </Cartao>
        <Cartao>
          <CabecalhoCartao
            titulo="Peças paradas"
            descricao={
              <span className="flex items-center gap-1">
                Com estoque e sem venda há 60 dias ou mais · {formatarMoeda(p.valorParadoCentavos)} em custo <Explicacao titulo="Giro e peças paradas" texto={EXPLICACOES.giro} />
              </span>
            }
          />
          <BarrasHorizontais
            formatar={formatarMoeda}
            cor="bg-status-abaixo"
            vazio="Nenhuma peça parada. Ótimo giro!"
            itens={p.paradas.map((x) => ({ chave: x.id, rotulo: x.nome, valor: x.valorParadoCentavos, href: "/relatorios?aba=giro", detalhe: `${x.saldo} pç · ${x.diasParado} dias sem vender` }))}
          />
        </Cartao>
      </div>
    </>
  );
}
