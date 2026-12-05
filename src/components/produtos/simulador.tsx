"use client";

import { Check, Info } from "lucide-react";
import { useMemo, useState } from "react";
import { BadgeStatus } from "@/components/ui/badge-status";
import { Botao } from "@/components/ui/botao";
import { CampoMoeda, CampoPercentual, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { calcularPrecificacao } from "@/lib/financeiro/precificacao";
import { montarContextoLoja, type ContextoLojaEntrada, type FormaPagamentoContexto } from "@/lib/financeiro/contexto";
import { formatarMoeda, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";

export interface ProdutoSimulado {
  id: string;
  nome: string;
  sku: string;
  custo_aquisicao_centavos: number | null;
  frete_rateado_centavos: number;
  embalagem_centavos: number;
  outros_custos_centavos: number;
  margem_desejada: number | null;
  preco_praticado_centavos: number | null;
}

interface Props {
  produto: ProdutoSimulado;
  entradas: ContextoLojaEntrada;
  formas: (FormaPagamentoContexto & { id: string })[];
  /** Grava o preço escolhido como preço praticado (só com clique explícito). */
  aoAplicar?: (precoCentavos: number) => void;
  aplicando?: boolean;
}

/**
 * Simulador de preço de uma peça. Nada aqui é gravado: só o botão "Aplicar"
 * muda o preço praticado, e só ele.
 */
export function Simulador({ produto: p, entradas, formas, aoAplicar, aplicando }: Props) {
  const [custo, setCusto] = useState(centavosParaTexto(p.custo_aquisicao_centavos));
  const [extras, setExtras] = useState(centavosParaTexto(p.frete_rateado_centavos + p.embalagem_centavos + p.outros_custos_centavos));
  const [margem, setMargem] = useState(decimalParaTextoPercentual(p.margem_desejada ?? entradas.configuracao?.margemPadrao ?? 0.2));
  const [preco, setPreco] = useState(centavosParaTexto(p.preco_praticado_centavos));
  const [formaId, setFormaId] = useState<string>("padrao");

  const forma = formaId === "padrao" ? entradas.formaPadrao : (formas.find((f) => f.id === formaId) ?? entradas.formaPadrao);
  const ctx = useMemo(() => montarContextoLoja({ ...entradas, formaPadrao: forma }), [entradas, forma]);

  const r = useMemo(() => {
    const custoC = custo.trim() === "" ? null : reaisParaCentavos(custo);
    return calcularPrecificacao({
      custos: {
        custoAquisicaoCentavos: custoC,
        outrosCustosCentavos: reaisParaCentavos(extras) ?? 0,
        taxaFixaVendaCentavos: ctx.taxaFixaVendaCentavos,
      },
      dv: ctx.dv,
      rf: ctx.rateio.rf,
      valorFixoPorPecaCentavos: ctx.rateio.valorPorPecaCentavos,
      margemDesejada: percentualParaDecimal(margem) ?? 0,
      precoPraticadoCentavos: preco.trim() === "" ? null : reaisParaCentavos(preco),
      toleranciaMargem: ctx.configuracao.toleranciaMargem,
    });
  }, [custo, extras, margem, preco, ctx]);

  // Sugerido para cima ao centavo, para nunca ficar abaixo da margem
  const sugeridoTeto = r.exato.precoSugerido ? Math.ceil(r.exato.precoSugerido.toNumber()) : null;
  const precoTestado = preco.trim() === "" ? null : reaisParaCentavos(preco);
  const mudou = precoTestado !== null && precoTestado > 0 && precoTestado !== p.preco_praticado_centavos;
  const custoMudou = custo !== centavosParaTexto(p.custo_aquisicao_centavos) || extras !== centavosParaTexto(p.frete_rateado_centavos + p.embalagem_centavos + p.outros_custos_centavos);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-texto-suave">Simulador</p>
        <h3 className="font-serif text-2xl font-semibold leading-tight text-marrom">{p.nome}</h3>
        <p className="text-xs text-texto-suave">{p.sku}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <CampoMoeda rotulo="Custo de compra" valor={custo} aoMudar={setCusto} />
        <CampoMoeda rotulo="Frete + emb. + outros" valor={extras} aoMudar={setExtras} />
        <CampoPercentual rotulo="Margem desejada" valor={margem} aoMudar={setMargem} />
        <CampoMoeda rotulo="Preço de venda" valor={preco} aoMudar={setPreco} />
      </div>

      {formas.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-texto-suave">Simular forma de pagamento</legend>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: "padrao", nome: entradas.formaPadrao ? `Padrão (${entradas.formaPadrao.nome})` : "Sem forma padrão", taxaPercentual: entradas.formaPadrao?.taxaPercentual ?? 0 }, ...formas].map((f) => {
              const ativo = formaId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => setFormaId(f.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${ativo ? "border-marrom bg-marrom text-creme" : "border-linha bg-creme text-texto hover:border-caramelo"}`}
                >
                  {f.nome} <span className="font-normal opacity-80">({formatarPercentual(f.taxaPercentual, 1)})</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="rounded-xl border border-linha bg-calculado p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-texto-suave">Preço sugerido</span>
          <span className="numeros font-serif text-3xl font-semibold text-marrom">{formatarMoeda(r.centavos.precoSugerido)}</span>
        </div>
        <dl className="mt-3 space-y-1.5 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-texto-suave">Taxas e impostos (DV)</dt>
            <dd className="numeros">{formatarPercentual(ctx.dv.toNumber())}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-texto-suave">Preço mínimo (lucro zero)</dt>
            <dd className="numeros">{formatarMoeda(r.centavos.precoMinimo)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-texto-suave">Lucro por peça no preço de venda</dt>
            <dd className={`numeros font-semibold ${(r.centavos.lucroEstimado ?? 0) < 0 ? "text-status-prejuizo" : ""}`}>{formatarMoeda(r.centavos.lucroEstimado)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-texto-suave">Margem de lucro</dt>
            <dd className="numeros">{formatarPercentual(r.razoes.margemLucro, 1)}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-texto-suave">Desconto máximo mantendo a margem</dt>
            <dd className="numeros">{r.razoes.descontoMaximo === null ? "—" : r.razoes.descontoMaximo < 0 ? "Já abaixo" : formatarPercentual(r.razoes.descontoMaximo, 1)}</dd>
          </div>
        </dl>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <BadgeStatus status={r.status} />
          {sugeridoTeto !== null && sugeridoTeto !== precoTestado && (
            <button type="button" className="text-xs font-semibold text-marrom underline underline-offset-2" onClick={() => setPreco(centavosParaTexto(sugeridoTeto))}>
              Usar o sugerido
            </button>
          )}
        </div>
        {r.status === "dados_insuficientes" && r.motivos.length > 0 && <p className="mt-2 text-xs text-texto-suave">{r.motivos[0]}</p>}
      </div>

      {custoMudou && (
        <p className="flex gap-1.5 text-xs text-texto-suave">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden /> Os custos alterados aqui são só simulação. Para gravar, edite o produto.
        </p>
      )}
      {aoAplicar && (
        <Botao disabled={!mudou} carregando={aplicando} onClick={() => precoTestado && aoAplicar(precoTestado)} className="w-full">
          <Check size={16} aria-hidden /> {mudou ? `Aplicar ${formatarMoeda(precoTestado)} ao catálogo` : "Altere o preço de venda para aplicar"}
        </Botao>
      )}
    </div>
  );
}
