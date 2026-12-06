"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BarrasHorizontais } from "@/components/graficos/barras";
import { ColunasAgrupadas, ColunasSimples, Linha, Rosca } from "@/components/graficos/analiticos";
import { Cartao, CabecalhoCartao } from "@/components/ui/cartao";
import { Selo } from "@/components/ui/selo";
import { formatarMoeda, formatarNumero, formatarPercentual } from "@/lib/formatos";
import type { Graficos } from "@/lib/relatorios/graficos";
import { nomeDoMes } from "@/lib/relatorios/periodo";

/** Valor curto para eixos: R$ 1,2 mil. */
const moedaCurta = (centavos: number) => {
  const reais = centavos / 100;
  if (Math.abs(reais) >= 1000) return `R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return formatarMoeda(centavos);
};
const pecas = (n: number) => `${formatarNumero(n)} pç`;

function Vazio({ children }: { children: ReactNode }) {
  return <p className="px-5 py-5 text-sm text-texto-suave">{children}</p>;
}

function Grafico({ titulo, descricao, children, largo = false }: { titulo: string; descricao?: ReactNode; children: ReactNode; largo?: boolean }) {
  return (
    <Cartao className={largo ? "md:col-span-2" : ""}>
      <CabecalhoCartao titulo={titulo} descricao={descricao} />
      {children}
    </Cartao>
  );
}

const realizado = <Selo tipo="realizado" />;
const estimado = <Selo tipo="estimado" />;

export function SecaoGraficos({ g, mes }: { g: Graficos; mes: string }) {
  const nome = nomeDoMes(mes);
  const algumMesComVenda = g.mensal.some((m) => m.pedidos > 0);
  const vendeuNoMes = g.porCategoria.length > 0 || g.porTamanho.length > 0;
  const metas = g.mensal.filter((m) => m.meta !== null);
  const totalClientes = g.clientes.novas + g.clientes.recorrentes;
  const contasComValor = g.contas.some((c) => c.pagar > 0 || c.receberEstimado > 0);

  return (
    <section className="mt-8" aria-labelledby="titulo-analises">
      <h2 id="titulo-analises" className="mb-1 font-serif text-2xl font-semibold text-marrom">
        Análises
      </h2>
      <p className="mb-4 text-sm text-texto-suave">
        Gráficos de {nome} e dos meses anteriores, só com vendas registradas e o cadastro. Toque numa barra ou fatia para ver o valor.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <Grafico
          largo
          titulo="Resultado mês a mês"
          descricao={
            <span className="flex flex-wrap items-center gap-1.5">
              Faturamento, custos das vendas (peças, taxas e impostos), despesas e resultado dos últimos 6 meses. Vendas {realizado} · despesas do cadastro {estimado}
            </span>
          }
        >
          {algumMesComVenda ? (
            <ColunasAgrupadas
              formatar={formatarMoeda}
              formatarEixo={moedaCurta}
              series={[{ nome: "Faturamento" }, { nome: "Custos das vendas" }, { nome: "Despesas", estimado: true }, { nome: "Resultado" }]}
              grupos={g.mensal.map((m) => ({ chave: m.mes, rotulo: m.rotulo, valores: [m.faturamento, m.custos, m.despesas, m.resultado] }))}
            />
          ) : (
            <Vazio>A evolução aparece aqui depois das primeiras vendas.</Vazio>
          )}
        </Grafico>

        <Grafico titulo="Faturamento por categoria" descricao={<span className="flex items-center gap-1.5">Vendas de {nome}, já sem devoluções {realizado}</span>}>
          {g.porCategoria.length ? <Rosca fatias={g.porCategoria} formatar={formatarMoeda} rotuloTotal="Faturamento" /> : <Vazio>Sem vendas neste mês.</Vazio>}
        </Grafico>

        <Grafico titulo="Formas de pagamento" descricao={<span className="flex items-center gap-1.5">Valor recebido em cada forma em {nome} (pagamento dividido conta em cada parte) {realizado}</span>}>
          {g.formas.length ? <Rosca fatias={g.formas} formatar={formatarMoeda} rotuloTotal="Recebido" /> : <Vazio>Sem pagamentos neste mês.</Vazio>}
        </Grafico>

        <Grafico titulo="Peças vendidas por tamanho" descricao={<span className="flex items-center gap-1.5">Peças de {nome}, já sem devoluções {realizado}</span>}>
          {g.porTamanho.length ? <ColunasSimples formatar={formatarNumero} itens={g.porTamanho.map((t) => ({ chave: t.chave, rotulo: t.nome, valor: t.valor }))} /> : <Vazio>Sem peças vendidas neste mês.</Vazio>}
        </Grafico>

        <Grafico titulo="Vendas por dia da semana" descricao={<span className="flex items-center gap-1.5">Número de vendas em {nome}; toque para ver o faturamento {realizado}</span>}>
          {vendeuNoMes ? (
            <ColunasSimples
              cor="var(--serie-2)"
              formatar={formatarNumero}
              itens={g.porDiaSemana.map((d) => ({ chave: d.chave, rotulo: d.nome.slice(0, 3), valor: d.pedidos, detalhe: `${d.pedidos} venda${d.pedidos === 1 ? "" : "s"} · ${formatarMoeda(d.receita)}` }))}
            />
          ) : (
            <Vazio>Sem vendas neste mês.</Vazio>
          )}
        </Grafico>

        <Grafico titulo="Despesas por categoria" descricao={<span className="flex items-center gap-1.5">Despesas de {nome}, do cadastro {estimado}</span>}>
          {g.despesasPorCategoria.length ? (
            <Rosca fatias={g.despesasPorCategoria} formatar={formatarMoeda} rotuloTotal="Despesas" />
          ) : (
            <Vazio>
              Nenhuma despesa cadastrada.{" "}
              <Link href="/despesas" className="font-semibold text-marrom underline-offset-4 hover:underline">
                Cadastrar
              </Link>
            </Vazio>
          )}
        </Grafico>

        <Grafico titulo="Clientes novas e recorrentes" descricao={<span className="flex items-center gap-1.5">Quem comprou em {nome}: primeira compra ou já era cliente {realizado}</span>}>
          {totalClientes ? (
            <>
              <Rosca
                formatar={(n) => `${formatarNumero(n)} cliente${n === 1 ? "" : "s"}`}
                rotuloTotal="Clientes"
                fatias={[
                  { chave: "novas", nome: "Novas", valor: g.clientes.novas, detalhe: `${formatarMoeda(g.clientes.receitaNovas)} em compras` },
                  { chave: "recorrentes", nome: "Recorrentes", valor: g.clientes.recorrentes, detalhe: `${formatarMoeda(g.clientes.receitaRecorrentes)} em compras` },
                ].filter((f) => f.valor > 0)}
              />
              {g.clientes.vendasSemCliente > 0 && <p className="px-5 pb-4 text-xs text-texto-suave">{g.clientes.vendasSemCliente} venda(s) sem cliente identificada não entram nesta conta.</p>}
            </>
          ) : (
            <Vazio>{g.clientes.vendasSemCliente > 0 ? `${g.clientes.vendasSemCliente} venda(s) neste mês, nenhuma com cliente identificada. Escolha a cliente no PDV para acompanhar quem volta.` : "Sem vendas neste mês."}</Vazio>
          )}
        </Grafico>

        <Grafico titulo="Ticket médio" descricao={<span className="flex items-center gap-1.5">Faturamento ÷ número de vendas, nos últimos 6 meses {realizado}</span>}>
          {g.mensal.some((m) => m.ticketMedio !== null) ? (
            <Linha formatar={formatarMoeda} pontos={g.mensal.map((m) => ({ chave: m.mes, rotulo: m.rotulo, valor: m.ticketMedio, detalhe: `${m.pedidos} venda${m.pedidos === 1 ? "" : "s"}` }))} />
          ) : (
            <Vazio>Sem vendas nos últimos 6 meses.</Vazio>
          )}
        </Grafico>

        <Grafico titulo="Meta × realizado" descricao="Meta de faturamento de cada mês e o que foi vendido">
          {metas.length ? (
            <>
              <ColunasAgrupadas
                formatar={formatarMoeda}
                formatarEixo={moedaCurta}
                series={[{ nome: "Meta", cor: "var(--serie-outros)" }, { nome: "Realizado", cor: "var(--serie-1)" }]}
                grupos={metas.map((m) => ({ chave: m.mes, rotulo: m.rotulo, valores: [m.meta!, m.faturamento] }))}
              />
              <ul className="space-y-1 px-5 pb-4 text-xs text-texto-suave">
                {metas.map((m) => (
                  <li key={m.mes} className="numeros flex justify-between">
                    <span>{m.rotulo}</span>
                    <span className="font-semibold text-texto">{formatarPercentual(m.meta ? m.faturamento / m.meta : null, 0)} da meta</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Vazio>Defina a meta do mês no cartão “Meta e ponto de equilíbrio” para comparar aqui.</Vazio>
          )}
        </Grafico>

        <Grafico titulo="Mais vendidas" descricao={<span className="flex items-center gap-1.5">Peças vendidas em {nome} {realizado}</span>}>
          <BarrasHorizontais
            formatar={pecas}
            vazio="Sem vendas neste mês."
            itens={g.maisVendidos.map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.pecas, detalhe: `${formatarMoeda(x.receita)} faturados` }))}
          />
        </Grafico>

        <Grafico titulo="Mais lucrativas" descricao={<span className="flex items-center gap-1.5">Resultado das vendas de {nome}, depois de custos, taxas e rateio {realizado}</span>}>
          <BarrasHorizontais
            formatar={formatarMoeda}
            cor="bg-status-dentro"
            vazio="Sem vendas com lucro neste mês."
            itens={g.maisLucrativos.map((x) => ({ chave: x.chave, rotulo: x.nome, valor: x.resultado, detalhe: `margem ${formatarPercentual(x.resultadoPercentual, 1)} · ${x.pecas} pç` }))}
          />
        </Grafico>

        <Grafico
          largo
          titulo="Contas a pagar × a receber"
          descricao={
            <span className="flex flex-wrap items-center gap-1.5">
              A pagar: contas com vencimento em cada mês (já pagas ou não). A receber: parcelas do cartão de vendas parceladas, uma por mês depois da venda, sem antecipação {estimado}
            </span>
          }
        >
          {contasComValor ? (
            <>
              <ColunasAgrupadas
                formatar={formatarMoeda}
                formatarEixo={moedaCurta}
                series={[{ nome: "A pagar", cor: "var(--serie-3)" }, { nome: "Já pago", cor: "var(--serie-outros)" }, { nome: "A receber", estimado: true, cor: "var(--serie-2)" }]}
                grupos={g.contas.map((c) => ({ chave: c.mes, rotulo: c.rotulo, valores: [c.pagar, c.pago, c.receberEstimado] }))}
              />
              {!g.temParcelado && <p className="px-5 pb-4 text-xs text-texto-suave">Nenhuma venda parcelada com parcelas a receber: o dinheiro das vendas entra na hora (PIX, débito, dinheiro ou crédito à vista).</p>}
            </>
          ) : (
            <Vazio>
              Nenhuma conta com vencimento nestes meses.{" "}
              <Link href="/despesas" className="font-semibold text-marrom underline-offset-4 hover:underline">
                Ver contas
              </Link>
            </Vazio>
          )}
        </Grafico>
      </div>
    </section>
  );
}
