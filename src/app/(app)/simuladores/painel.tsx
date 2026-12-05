"use client";

import { Info } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { BadgeStatus } from "@/components/ui/badge-status";
import { CampoMoeda, CampoPercentual, Campo, Selecao, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { Cartao, CabecalhoCartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Selo } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import { montarContextoLoja, type ContextoLojaEntrada, type ProdutoParaPrecificar } from "@/lib/financeiro/contexto";
import type { PrecificacaoResultado } from "@/lib/financeiro/precificacao";
import { pontoEquilibrio } from "@/lib/financeiro/vendas";
import { ROTULO_STATUS, type StatusRentabilidade } from "@/lib/financeiro/status";
import { formatarMoeda, formatarMultiplicador, formatarNumero, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import {
  compararMeios,
  parametrosDoContexto,
  simularCusto,
  simularDesconto,
  simularLoja,
  simularPeca,
  type CanalSimulado,
  type MeioPagamento,
  type ParametrosSimulacao,
  type PecaSimulada,
} from "@/lib/simuladores/simuladores";

export interface DadosSimuladores {
  entradas: ContextoLojaEntrada;
  formas: MeioPagamento[];
  canais: CanalSimulado[];
  produtos: (ProdutoParaPrecificar & { id: string; nome: string; sku: string })[];
  despesasFixasMensaisCentavos: number;
  vendasRecentes: { dias: number; mcPercentual: number | null; precoMedioPecaCentavos: number | null; pedidos: number } | null;
}

const ABAS = [
  { id: "peca", rotulo: "Preço e desconto" },
  { id: "custo", rotulo: "Aumento de custo" },
  { id: "meios", rotulo: "Meios de pagamento" },
  { id: "loja", rotulo: "Taxas e despesas" },
  { id: "pe", rotulo: "Ponto de equilíbrio" },
  { id: "cenarios", rotulo: "Cenários lado a lado" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

const moeda = (t: string) => (t.trim() === "" ? null : reaisParaCentavos(t));
const pct = (t: string) => (t.trim() === "" ? null : percentualParaDecimal(t));

function Linha({ rotulo, valor, forte, alerta }: { rotulo: ReactNode; valor: ReactNode; forte?: boolean; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-sm text-texto-suave">{rotulo}</dt>
      <dd className={`numeros text-right ${forte ? "font-serif text-2xl font-semibold text-marrom" : "text-sm font-semibold text-texto"} ${alerta ? "text-status-prejuizo!" : ""}`}>{valor}</dd>
    </div>
  );
}

function Resultado({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-linha bg-calculado p-4">
      <p className="mb-1 text-xs font-semibold text-texto-suave">{titulo}</p>
      <dl className="divide-y divide-linha/60">{children}</dl>
    </div>
  );
}

interface FormPeca {
  produtoId: string;
  custo: string;
  extras: string;
  preco: string;
  margem: string;
}

function pecaDoForm(f: FormPeca): PecaSimulada {
  return { custoCompraCentavos: moeda(f.custo), freteCentavos: 0, embalagemCentavos: 0, outrosCentavos: moeda(f.extras) ?? 0, precoCentavos: moeda(f.preco), margemDesejada: pct(f.margem) ?? 0 };
}

export function PainelSimuladores({ entradas, formas, canais, produtos, despesasFixasMensaisCentavos, vendasRecentes }: DadosSimuladores) {
  const [aba, setAba] = useState<Aba>("peca");
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const params = useMemo(() => parametrosDoContexto(ctx), [ctx]);
  const margemPadrao = ctx.configuracao.margemPadrao;
  const [form, setForm] = useState<FormPeca>({ produtoId: "", custo: "", extras: "", preco: "", margem: decimalParaTextoPercentual(margemPadrao) });
  const peca = pecaDoForm(form);
  const mudar = (campo: keyof FormPeca) => (t: string) => setForm((f) => ({ ...f, [campo]: t }));

  function escolherProduto(id: string) {
    const p = produtos.find((x) => x.id === id);
    if (!p) return setForm((f) => ({ ...f, produtoId: "" }));
    setForm({
      produtoId: id,
      custo: centavosParaTexto(p.custoAquisicaoCentavos),
      extras: centavosParaTexto(p.freteRateadoCentavos + p.embalagemCentavos + p.outrosCustosCentavos),
      preco: centavosParaTexto(p.precoPraticadoCentavos),
      margem: decimalParaTextoPercentual(p.margemDesejada ?? margemPadrao),
    });
  }

  const usaPeca = aba === "peca" || aba === "custo" || aba === "meios";

  return (
    <>
      <CabecalhoPagina
        titulo="Simuladores"
        descricao={
          <span className="flex flex-wrap items-center gap-2">
            Teste preços, custos e taxas com as fórmulas da precificação. <strong className="font-semibold">Nada aqui é gravado.</strong> <Selo tipo="estimado" />
          </span>
        }
      />

      <div className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="tablist" aria-label="Simuladores">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={`shrink-0 rounded-xl border px-3 py-2 text-sm font-semibold transition ${aba === a.id ? "border-marrom bg-marrom text-creme" : "border-linha bg-papel text-texto hover:border-caramelo"}`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {usaPeca && (
        <Cartao className="mb-4">
          <CabecalhoCartao titulo="Peça" descricao="Escolha uma peça do catálogo para preencher, ou digite os valores. Taxas e rateio vêm do cadastro da loja." />
          <div className="grid gap-3 px-5 py-4 sm:grid-cols-2 lg:grid-cols-5">
            <Selecao rotulo="Peça do catálogo" value={form.produtoId} onChange={(e) => escolherProduto(e.target.value)} classeEnvoltorio="sm:col-span-2 lg:col-span-1">
              <option value="">Digitar valores</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} ({p.sku})
                </option>
              ))}
            </Selecao>
            <CampoMoeda rotulo="Custo de compra" valor={form.custo} aoMudar={mudar("custo")} />
            <CampoMoeda rotulo="Frete + emb. + outros" valor={form.extras} aoMudar={mudar("extras")} />
            <CampoMoeda rotulo="Preço de venda" valor={form.preco} aoMudar={mudar("preco")} />
            <CampoPercentual rotulo="Margem desejada" valor={form.margem} aoMudar={mudar("margem")} />
          </div>
          <p className="px-5 pb-4 text-xs text-texto-suave">
            Taxas e impostos da loja: {formatarPercentual(params.dv, 2)}
            {ctx.rateio.metodo === "percentual" ? ` · rateio das despesas fixas: ${formatarPercentual(params.rf, 2)} do preço` : ` · valor fixo por peça: ${formatarMoeda(params.valorPorPecaCentavos)}`}
            {params.taxaFixaVendaCentavos > 0 && ` · taxa fixa por venda: ${formatarMoeda(params.taxaFixaVendaCentavos)}`}
          </p>
        </Cartao>
      )}

      {aba === "peca" && <AbaPeca peca={peca} params={params} />}
      {aba === "custo" && <AbaCusto peca={peca} params={params} />}
      {aba === "meios" && <AbaMeios peca={peca} params={params} aliquota={ctx.configuracao.aliquotaImpostoVenda} formas={formas} canais={canais} />}
      {aba === "loja" && <AbaLoja entradas={entradas} produtos={produtos} despesasFixas={despesasFixasMensaisCentavos} />}
      {aba === "pe" && <AbaPontoEquilibrio despesasFixas={despesasFixasMensaisCentavos} vendas={vendasRecentes} />}
      {aba === "cenarios" && <AbaCenarios inicial={form} params={params} />}
    </>
  );
}

function Motivo({ r }: { r: PrecificacaoResultado }) {
  return r.status === "dados_insuficientes" && r.motivos[0] ? <p className="mt-2 text-xs text-texto-suave">{r.motivos[0]}</p> : null;
}

function AbaPeca({ peca, params }: { peca: PecaSimulada; params: ParametrosSimulacao }) {
  const [desconto, setDesconto] = useState("10");
  const r = simularPeca(peca, params);
  const d = simularDesconto(peca, params, pct(desconto) ?? 0);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Cartao>
        <CabecalhoCartao titulo="Preço por margem" descricao="Quanto cobrar para ter a margem desejada, e quanto pagar no máximo pela peça." />
        <div className="px-5 py-4">
          <Resultado titulo="Resultado">
            <Linha rotulo="Preço sugerido (com a margem desejada)" valor={formatarMoeda(r.centavos.precoSugerido)} forte />
            <Linha rotulo="Preço mínimo (lucro zero)" valor={formatarMoeda(r.centavos.precoMinimo)} />
            <Linha rotulo="Custo direto por peça" valor={formatarMoeda(r.centavos.custosDiretos)} />
            <Linha rotulo="Lucro por peça no preço de venda" valor={formatarMoeda(r.centavos.lucroEstimado)} alerta={(r.centavos.lucroEstimado ?? 0) < 0} />
            <Linha rotulo="Margem de lucro" valor={formatarPercentual(r.razoes.margemLucro, 1)} />
            <Linha rotulo="Markup (preço ÷ custo)" valor={formatarMultiplicador(r.razoes.markupMultiplicador)} />
            <Linha rotulo="Custo máximo de compra para este preço" valor={r.centavos.custoMaximoAquisicao !== null && r.centavos.custoMaximoAquisicao < 0 ? "Nenhum (preço baixo demais)" : formatarMoeda(r.centavos.custoMaximoAquisicao)} />
          </Resultado>
          <div className="mt-3 flex items-center justify-between gap-2">
            <BadgeStatus status={r.status} />
          </div>
          <Motivo r={r} />
        </div>
      </Cartao>
      <Cartao>
        <CabecalhoCartao titulo="Desconto" descricao="O que acontece com o lucro se você der um desconto nesse preço." />
        <div className="space-y-4 px-5 py-4">
          <CampoPercentual rotulo="Desconto" valor={desconto} aoMudar={setDesconto} classeEnvoltorio="max-w-40" />
          {d === null ? (
            <p className="text-sm text-texto-suave">Informe o preço de venda para simular o desconto.</p>
          ) : (
            <>
              <Resultado titulo="Com o desconto">
                <Linha rotulo="Preço final" valor={formatarMoeda(d.precoFinalCentavos)} forte />
                <Linha rotulo="Lucro por peça" valor={formatarMoeda(d.comDesconto.centavos.lucroEstimado)} alerta={(d.comDesconto.centavos.lucroEstimado ?? 0) < 0} />
                <Linha rotulo="Margem de lucro" valor={formatarPercentual(d.comDesconto.razoes.margemLucro, 1)} />
                <Linha rotulo="Desconto máximo mantendo a margem" valor={d.descontoMaximoMargem === null ? "—" : d.descontoMaximoMargem < 0 ? "Preço já está abaixo" : formatarPercentual(d.descontoMaximoMargem, 1)} />
                <Linha rotulo="Desconto máximo sem prejuízo" valor={d.descontoMaximoSemPrejuizo === null ? "—" : d.descontoMaximoSemPrejuizo < 0 ? "Preço já dá prejuízo" : formatarPercentual(d.descontoMaximoSemPrejuizo, 1)} />
              </Resultado>
              <BadgeStatus status={d.comDesconto.status} />
              <Motivo r={d.comDesconto} />
            </>
          )}
        </div>
      </Cartao>
    </div>
  );
}

function AbaCusto({ peca, params }: { peca: PecaSimulada; params: ParametrosSimulacao }) {
  const [novo, setNovo] = useState("");
  const base = peca.custoCompraCentavos;
  const novoC = moeda(novo);
  const s = novoC === null ? null : simularCusto(peca, params, novoC);
  const linhas: [string, (r: PrecificacaoResultado) => ReactNode][] = [
    ["Custo direto por peça", (r) => formatarMoeda(r.centavos.custosDiretos)],
    ["Preço sugerido", (r) => formatarMoeda(r.centavos.precoSugerido)],
    ["Preço mínimo", (r) => formatarMoeda(r.centavos.precoMinimo)],
    ["Lucro no preço atual", (r) => formatarMoeda(r.centavos.lucroEstimado)],
    ["Margem de lucro", (r) => formatarPercentual(r.razoes.margemLucro, 1)],
    ["Status", (r) => <BadgeStatus status={r.status} />],
  ];
  return (
    <Cartao>
      <CabecalhoCartao titulo="Aumento de custo" descricao="O fornecedor subiu o preço? Veja o efeito mantendo o preço de venda atual." />
      <div className="space-y-4 px-5 py-4">
        <div className="flex flex-wrap items-end gap-3">
          <CampoMoeda rotulo="Novo custo de compra" valor={novo} aoMudar={setNovo} classeEnvoltorio="w-48" />
          {base !== null &&
            [0.05, 0.1, 0.2].map((a) => (
              <button key={a} type="button" onClick={() => setNovo(centavosParaTexto(Math.round(base * (1 + a))))} className="rounded-lg border border-linha bg-creme px-2.5 py-2 text-xs font-semibold text-texto hover:border-caramelo">
                +{a * 100}%
              </button>
            ))}
        </div>
        {base === null ? (
          <p className="text-sm text-texto-suave">Informe o custo de compra atual da peça acima.</p>
        ) : s === null ? (
          <p className="text-sm text-texto-suave">Digite o novo custo ou use um dos atalhos.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Tabela>
                <thead>
                  <tr>
                    <Th>&nbsp;</Th>
                    <Th alinhar="direita">Hoje ({formatarMoeda(base)})</Th>
                    <Th alinhar="direita">Com o novo custo ({formatarMoeda(novoC)})</Th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map(([rotulo, f]) => (
                    <tr key={rotulo}>
                      <Td>{rotulo}</Td>
                      <Td alinhar="direita" className="numeros">{f(s.antes)}</Td>
                      <Td alinhar="direita" className="numeros">{f(s.depois)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </div>
            {s.variacaoLucroCentavos !== null && (
              <p className="text-sm text-texto">
                No preço atual, cada peça vendida {s.variacaoLucroCentavos < 0 ? "deixa de dar" : "passa a dar"} <strong className="numeros">{formatarMoeda(Math.abs(s.variacaoLucroCentavos))}</strong> {s.variacaoLucroCentavos < 0 ? "de lucro" : "a mais de lucro"}. Para manter a margem, o preço sugerido vai para <strong className="numeros">{formatarMoeda(s.depois.centavos.precoSugerido)}</strong>.
              </p>
            )}
          </>
        )}
      </div>
    </Cartao>
  );
}

function AbaMeios({ peca, params, aliquota, formas, canais }: { peca: PecaSimulada; params: ParametrosSimulacao; aliquota: number; formas: MeioPagamento[]; canais: CanalSimulado[] }) {
  if (formas.length === 0) return <p className="text-sm text-texto-suave">Cadastre as formas de pagamento em Taxas e canais para comparar.</p>;
  if (peca.precoCentavos === null) return <p className="text-sm text-texto-suave">Informe o preço de venda da peça acima.</p>;
  const linhas = compararMeios(peca, { rf: params.rf, valorPorPecaCentavos: params.valorPorPecaCentavos, tolerancia: params.tolerancia, aliquotaImposto: aliquota }, formas, canais);
  return (
    <Cartao>
      <CabecalhoCartao titulo="Meios de pagamento e canais" descricao={`Mesma peça vendida a ${formatarMoeda(peca.precoCentavos)} em cada forma de pagamento e canal. Imposto de ${formatarPercentual(aliquota, 2)} em todas.`} />
      <div className="overflow-x-auto">
        <Tabela>
          <thead>
            <tr>
              <Th>Forma</Th>
              <Th>Canal</Th>
              <Th alinhar="direita">Taxas</Th>
              <Th alinhar="direita">Entra no caixa</Th>
              <Th alinhar="direita">Lucro</Th>
              <Th alinhar="direita">Margem</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={`${l.forma}-${l.canal}`}>
                <Td className="font-medium">{l.forma}</Td>
                <Td>{l.canal}</Td>
                <Td alinhar="direita" className="numeros">{formatarMoeda(l.taxasCentavos)}</Td>
                <Td alinhar="direita" className="numeros">{formatarMoeda(l.liquidoCentavos)}</Td>
                <Td alinhar="direita" className={`numeros font-semibold ${(l.lucroCentavos ?? 0) < 0 ? "text-status-prejuizo" : ""}`}>{formatarMoeda(l.lucroCentavos)}</Td>
                <Td alinhar="direita" className="numeros">{formatarPercentual(l.margemLucro, 1)}</Td>
                <Td><BadgeStatus status={l.status} /></Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </div>
      <p className="flex gap-1.5 px-5 py-3 text-xs text-texto-suave">
        <Info size={13} className="mt-0.5 shrink-0" aria-hidden /> &quot;Taxas&quot; soma maquininha, canal, comissão e taxa fixa da forma (sem o imposto). O lucro já desconta imposto, custos e o rateio das despesas fixas.
      </p>
    </Cartao>
  );
}

const STATUS_ORDEM: StatusRentabilidade[] = ["prejuizo", "abaixo_margem", "dentro_margem", "acima_margem", "dados_insuficientes"];

function AbaLoja({ entradas, produtos, despesasFixas }: { entradas: ContextoLojaEntrada; produtos: DadosSimuladores["produtos"]; despesasFixas: number }) {
  const cfg = montarContextoLoja(entradas).configuracao;
  const [imposto, setImposto] = useState(decimalParaTextoPercentual(cfg.aliquotaImpostoVenda));
  const [extra, setExtra] = useState("");
  const [fixas, setFixas] = useState(centavosParaTexto(despesasFixas));
  const [faturamento, setFaturamento] = useState(centavosParaTexto(cfg.faturamentoReferenciaCentavos));
  const [margem, setMargem] = useState(decimalParaTextoPercentual(cfg.margemPadrao));

  const r = useMemo(
    () =>
      simularLoja(produtos, entradas, {
        aliquotaImposto: pct(imposto) ?? undefined,
        taxaExtra: pct(extra) ?? undefined,
        despesasFixasMensaisCentavos: moeda(fixas) ?? undefined,
        faturamentoReferenciaCentavos: moeda(faturamento) ?? undefined,
        margemPadrao: pct(margem) ?? undefined,
      }),
    [produtos, entradas, imposto, extra, fixas, faturamento, margem],
  );
  const antesCtx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  const mudancas = r.linhas
    .filter((l) => l.antes.status !== l.depois.status || l.antes.centavos.lucroEstimado !== l.depois.centavos.lucroEstimado)
    .sort((a, b) => (a.depois.centavos.lucroEstimado ?? 0) - (a.antes.centavos.lucroEstimado ?? 0) - ((b.depois.centavos.lucroEstimado ?? 0) - (b.antes.centavos.lucroEstimado ?? 0)))
    .slice(0, 15);
  const porPeca = antesCtx.rateio.metodo === "valor_por_peca";

  return (
    <div className="space-y-4">
      <Cartao>
        <CabecalhoCartao titulo="E se a loja mudar?" descricao="Mude impostos, taxas, despesas fixas ou a margem padrão e veja o efeito em todas as peças ativas, com os preços de hoje." />
        <div className="grid gap-3 px-5 py-4 sm:grid-cols-2 lg:grid-cols-5">
          <CampoPercentual rotulo="Imposto sobre a venda" valor={imposto} aoMudar={setImposto} />
          <CampoPercentual rotulo="Taxa a mais (pontos %)" valor={extra} aoMudar={setExtra} ajuda="Ex.: 1 = maquininha 1 ponto mais cara" />
          <CampoMoeda rotulo="Despesas fixas por mês" valor={fixas} aoMudar={setFixas} />
          <CampoMoeda rotulo="Faturamento de referência" valor={faturamento} aoMudar={setFaturamento} disabled={porPeca} ajuda={porPeca ? "Não usado: o rateio é por peça" : undefined} />
          <CampoPercentual rotulo="Margem padrão" valor={margem} aoMudar={setMargem} ajuda="Só para peças sem margem própria" />
        </div>
        <div className="grid gap-3 border-t border-linha px-5 py-4 text-sm sm:grid-cols-3">
          <p>
            Taxas e impostos: <span className="numeros font-semibold">{formatarPercentual(antesCtx.dv.toNumber())}</span> → <span className="numeros font-semibold">{formatarPercentual(r.contextoDepois.dv.toNumber())}</span>
          </p>
          <p>
            {porPeca ? "Valor fixo por peça" : "Rateio das fixas"}:{" "}
            <span className="numeros font-semibold">{porPeca ? formatarMoeda(antesCtx.rateio.valorPorPecaCentavos?.toNumber()) : formatarPercentual(antesCtx.rateio.rf?.toNumber())}</span> →{" "}
            <span className="numeros font-semibold">{porPeca ? formatarMoeda(r.contextoDepois.rateio.valorPorPecaCentavos?.toNumber()) : formatarPercentual(r.contextoDepois.rateio.rf?.toNumber())}</span>
            {porPeca && antesCtx.rateio.manual && <span className="block text-xs text-texto-suave">Valor por peça digitado em Configurações: não muda com as despesas.</span>}
          </p>
          <p>
            Lucro somando 1 peça de cada: <span className="numeros font-semibold">{formatarMoeda(r.lucroTotalAntes)}</span> → <span className={`numeros font-semibold ${r.lucroTotalDepois < r.lucroTotalAntes ? "text-status-prejuizo" : ""}`}>{formatarMoeda(r.lucroTotalDepois)}</span>
          </p>
        </div>
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao>
          <CabecalhoCartao titulo="Peças por status" descricao={r.pioram > 0 ? `${r.pioram} peça(s) saem da margem` : "Nenhuma peça sai da margem"} />
          <div className="overflow-x-auto">
            <Tabela>
              <thead>
                <tr>
                  <Th>Status</Th>
                  <Th alinhar="direita">Hoje</Th>
                  <Th alinhar="direita">Simulado</Th>
                </tr>
              </thead>
              <tbody>
                {STATUS_ORDEM.map((s) => (
                  <tr key={s}>
                    <Td>{ROTULO_STATUS[s]}</Td>
                    <Td alinhar="direita" className="numeros">{r.contagem[s].antes}</Td>
                    <Td alinhar="direita" className="numeros font-semibold">{r.contagem[s].depois}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </div>
        </Cartao>
        <Cartao className="lg:col-span-2">
          <CabecalhoCartao titulo="Peças mais afetadas" descricao="Lucro por peça no preço de hoje, antes e depois. Nenhum preço é alterado." />
          {mudancas.length === 0 ? (
            <p className="px-5 py-6 text-sm text-texto-suave">Mude algum valor acima para ver o efeito.</p>
          ) : (
            <div className="overflow-x-auto">
              <Tabela>
                <thead>
                  <tr>
                    <Th>Peça</Th>
                    <Th alinhar="direita">Lucro hoje</Th>
                    <Th alinhar="direita">Simulado</Th>
                    <Th>Status simulado</Th>
                    <Th alinhar="direita">Preço sugerido</Th>
                  </tr>
                </thead>
                <tbody>
                  {mudancas.map((l) => (
                    <tr key={l.id}>
                      <Td className="max-w-48 truncate font-medium">{l.nome}</Td>
                      <Td alinhar="direita" className="numeros">{formatarMoeda(l.antes.centavos.lucroEstimado)}</Td>
                      <Td alinhar="direita" className={`numeros font-semibold ${(l.depois.centavos.lucroEstimado ?? 0) < 0 ? "text-status-prejuizo" : ""}`}>{formatarMoeda(l.depois.centavos.lucroEstimado)}</Td>
                      <Td><BadgeStatus status={l.depois.status} /></Td>
                      <Td alinhar="direita" className="numeros">{formatarMoeda(l.depois.centavos.precoSugerido)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </div>
          )}
        </Cartao>
      </div>
    </div>
  );
}

function AbaPontoEquilibrio({ despesasFixas, vendas }: { despesasFixas: number; vendas: DadosSimuladores["vendasRecentes"] }) {
  const [fixas, setFixas] = useState(centavosParaTexto(despesasFixas));
  const [mc, setMc] = useState(vendas?.mcPercentual != null ? decimalParaTextoPercentual(vendas.mcPercentual) : "");
  const [precoPeca, setPrecoPeca] = useState(centavosParaTexto(vendas?.precoMedioPecaCentavos ?? null));
  const [dias, setDias] = useState("26");
  const f = moeda(fixas);
  const m = pct(mc);
  const pe = f !== null && m !== null && m > 0 ? pontoEquilibrio(f, m).centavos : null;
  const p = moeda(precoPeca);
  const d = Number(dias);
  const pecas = pe !== null && p !== null && p > 0 ? Math.ceil(pe / p) : null;
  const diasOk = Number.isInteger(d) && d > 0 && d <= 31;
  return (
    <Cartao>
      <CabecalhoCartao
        titulo="Ponto de equilíbrio"
        descricao={vendas ? `Preenchido com as despesas fixas do cadastro e a margem e o preço médio das vendas dos últimos ${vendas.dias} dias (${vendas.pedidos} pedido(s)).` : "Preenchido com as despesas fixas do cadastro. Sem vendas nos últimos 90 dias: digite a margem."}
      />
      <div className="grid gap-4 px-5 py-4 lg:grid-cols-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <CampoMoeda rotulo="Despesas fixas por mês" valor={fixas} aoMudar={setFixas} />
          <CampoPercentual rotulo="Margem de contribuição" valor={mc} aoMudar={setMc} ajuda="Receita − impostos − taxas − custo das peças" />
          <CampoMoeda rotulo="Preço médio por peça" valor={precoPeca} aoMudar={setPrecoPeca} />
          <Campo rotulo="Dias de venda no mês" inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} />
        </div>
        <Resultado titulo="Para não ter prejuízo">
          <Linha rotulo="Faturamento por mês" valor={m !== null && m <= 0 ? "Impossível com margem ≤ 0" : formatarMoeda(pe)} forte />
          <Linha rotulo="Por dia de venda" valor={pe !== null && diasOk ? formatarMoeda(Math.ceil(pe / d)) : "—"} />
          <Linha rotulo="Peças por mês" valor={pecas === null ? "—" : formatarNumero(pecas)} />
          <Linha rotulo="Peças por dia" valor={pecas !== null && diasOk ? formatarNumero(pecas / d, 1) : "—"} />
        </Resultado>
      </div>
      <p className="px-5 pb-4 text-xs text-texto-suave">Ponto de equilíbrio = despesas fixas ÷ margem de contribuição %. Peças = ponto de equilíbrio ÷ preço médio por peça (arredondado para cima).</p>
    </Cartao>
  );
}

interface FormCenario extends FormPeca {
  dv: string;
  rf: string;
  porPeca: string;
}

function AbaCenarios({ inicial, params }: { inicial: FormPeca; params: ParametrosSimulacao }) {
  const base: FormCenario = {
    ...inicial,
    dv: decimalParaTextoPercentual(params.dv),
    rf: decimalParaTextoPercentual(params.rf ?? 0),
    porPeca: centavosParaTexto(params.valorPorPecaCentavos ?? 0),
  };
  const [cenarios, setCenarios] = useState<FormCenario[]>([base, { ...base }, { ...base }]);
  const mudar = (k: number, campo: keyof FormCenario) => (t: string) => setCenarios((cs) => cs.map((c, i) => (i === k ? { ...c, [campo]: t } : c)));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {cenarios.map((c, k) => {
        const r = simularPeca(pecaDoForm(c), { ...params, dv: pct(c.dv) ?? 0, rf: pct(c.rf) ?? 0, valorPorPecaCentavos: moeda(c.porPeca) ?? 0 });
        return (
          <Cartao key={k}>
            <CabecalhoCartao titulo={`Cenário ${k + 1}`} descricao={k === 0 ? "Começa com a peça escolhida em Preço e desconto e as taxas de hoje" : "Mude o que quiser e compare"} />
            <div className="grid grid-cols-2 gap-3 px-5 py-4">
              <CampoMoeda rotulo="Custo de compra" valor={c.custo} aoMudar={mudar(k, "custo")} />
              <CampoMoeda rotulo="Frete + outros" valor={c.extras} aoMudar={mudar(k, "extras")} />
              <CampoMoeda rotulo="Preço de venda" valor={c.preco} aoMudar={mudar(k, "preco")} />
              <CampoPercentual rotulo="Margem desejada" valor={c.margem} aoMudar={mudar(k, "margem")} />
              <CampoPercentual rotulo="Taxas e impostos" valor={c.dv} aoMudar={mudar(k, "dv")} />
              <CampoPercentual rotulo="Rateio das fixas" valor={c.rf} aoMudar={mudar(k, "rf")} />
              <CampoMoeda rotulo="Fixo por peça" valor={c.porPeca} aoMudar={mudar(k, "porPeca")} classeEnvoltorio="col-span-2" />
            </div>
            <div className="px-5 pb-4">
              <Resultado titulo="Resultado">
                <Linha rotulo="Preço sugerido" valor={formatarMoeda(r.centavos.precoSugerido)} forte />
                <Linha rotulo="Preço mínimo" valor={formatarMoeda(r.centavos.precoMinimo)} />
                <Linha rotulo="Lucro por peça" valor={formatarMoeda(r.centavos.lucroEstimado)} alerta={(r.centavos.lucroEstimado ?? 0) < 0} />
                <Linha rotulo="Margem de lucro" valor={formatarPercentual(r.razoes.margemLucro, 1)} />
              </Resultado>
              <div className="mt-3">
                <BadgeStatus status={r.status} />
              </div>
              <Motivo r={r} />
            </div>
          </Cartao>
        );
      })}
    </div>
  );
}
