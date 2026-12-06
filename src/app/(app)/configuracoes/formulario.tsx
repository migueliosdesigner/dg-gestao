"use client";

import { Save } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { useResultadoAcao } from "@/components/comum/usar-resultado";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { Campo, CampoMoeda, CampoPercentual, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { ValorCalculado } from "@/components/ui/valor-calculado";
import { montarContextoLoja, precificarProduto, type CanalContexto, type FormaPagamentoContexto } from "@/lib/financeiro/contexto";
import type { DespesaParaRateio } from "@/lib/financeiro/periodicidade";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { formatarMoeda, formatarPercentual, percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";
import type { LinhaConfiguracao } from "@/lib/dados/mapeadores";
import { salvarConfiguracoes, type ResultadoComImpacto } from "./acoes";

interface Props {
  configuracao: LinhaConfiguracao | null;
  despesas: DespesaParaRateio[];
  formaPadrao: FormaPagamentoContexto | null;
  canalPadrao: CanalContexto | null;
}

export function FormularioConfiguracoes({ configuracao: c, despesas, formaPadrao, canalPadrao }: Props) {
  const [estado, acao, salvando] = useActionState<ResultadoComImpacto, FormData>(salvarConfiguracoes, { ok: true });
  useResultadoAcao(estado);
  const erro = (campo: string) => (!estado.ok ? estado.campos?.[campo] : undefined);

  const [nome, setNome] = useState(c?.nome_loja ?? "Dany Gontijo Concept");
  const [faturamento, setFaturamento] = useState(centavosParaTexto(c ? Number(c.faturamento_referencia_centavos) || null : null));
  const [metodo, setMetodo] = useState<"percentual" | "valor_por_peca">(c?.metodo_rateio === "valor_por_peca" ? "valor_por_peca" : "percentual");
  const [pecas, setPecas] = useState(c?.pecas_previstas_mes ? String(c.pecas_previstas_mes) : "");
  const [valorPeca, setValorPeca] = useState(centavosParaTexto(c?.valor_fixo_por_peca_centavos ?? null));
  const [margem, setMargem] = useState(decimalParaTextoPercentual(c ? Number(c.margem_padrao) : 0.2));
  const [tolerancia, setTolerancia] = useState(decimalParaTextoPercentual(c ? Number(c.tolerancia_margem) : 0.05));
  const [imposto, setImposto] = useState(decimalParaTextoPercentual(c ? Number(c.aliquota_imposto_venda) : 0));

  // Prévia ao vivo com o mesmo motor usado no servidor
  const previa = useMemo(() => {
    const pecasN = Number(pecas);
    const ctx = montarContextoLoja({
      configuracao: {
        faturamentoReferenciaCentavos: reaisParaCentavos(faturamento) ?? 0,
        metodoRateio: metodo,
        pecasPrevistasMes: Number.isInteger(pecasN) && pecasN > 0 ? pecasN : null,
        valorFixoPorPecaCentavos: valorPeca.trim() === "" ? null : reaisParaCentavos(valorPeca),
        margemPadrao: percentualParaDecimal(margem) ?? 0,
        toleranciaMargem: percentualParaDecimal(tolerancia) ?? 0,
        aliquotaImpostoVenda: percentualParaDecimal(imposto) ?? 0,
      },
      despesas,
      formaPadrao,
      canalPadrao,
    });
    const exemplo = precificarProduto(
      { custoAquisicaoCentavos: 10000, freteRateadoCentavos: 0, embalagemCentavos: 0, outrosCustosCentavos: 0, margemDesejada: null, precoPraticadoCentavos: null },
      ctx,
    );
    return { ctx, exemplo };
  }, [faturamento, metodo, pecas, valorPeca, margem, tolerancia, imposto, despesas, formaPadrao, canalPadrao]);

  const { ctx, exemplo } = previa;
  const fixas = arredondarCentavos(ctx.despesasFixasMensaisCentavos);
  const valorPecaCalculado =
    ctx.despesasFixasMensaisCentavos.gt(0) && Number(pecas) > 0 ? arredondarCentavos(ctx.despesasFixasMensaisCentavos.div(Number(pecas))) : null;

  return (
    <form action={acao} className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      <div className="flex flex-col gap-5">
        <Cartao>
          <CabecalhoCartao titulo="Loja" descricao="Usado nos relatórios e exportações." />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Campo rotulo="Nome da loja" name="nome_loja" value={nome} onChange={(e) => setNome(e.target.value)} obrigatorio erro={erro("nome_loja")} />
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao
            titulo="Despesas fixas no preço"
            descricao="Como o aluguel, os salários e os sistemas entram no preço de cada peça. Os dois métodos não se somam."
          />
          <div className="flex flex-col gap-4 p-5">
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="sr-only">Método de rateio</legend>
              {(
                [
                  ["percentual", "Percentual do faturamento", "Despesas fixas ÷ faturamento mensal. Cada peça paga uma fatia proporcional ao preço."],
                  ["valor_por_peca", "Valor fixo por peça", "Um valor em reais somado ao custo de cada peça (como na planilha)."],
                ] as const
              ).map(([valor, titulo, texto]) => (
                <label
                  key={valor}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-colors ${metodo === valor ? "border-marrom bg-creme/60" : "border-linha hover:border-caramelo"}`}
                >
                  <input type="radio" name="metodo_rateio" value={valor} checked={metodo === valor} onChange={() => setMetodo(valor)} className="mt-1 accent-[var(--marrom)]" />
                  <span>
                    <span className="block text-sm font-semibold text-texto">{titulo}</span>
                    <span className="block text-xs text-texto-suave">{texto}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            {metodo === "percentual" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoMoeda
                  rotulo="Faturamento mensal de referência"
                  name="faturamento_referencia_centavos"
                  valor={faturamento}
                  aoMudar={setFaturamento}
                  erro={erro("faturamento_referencia_centavos")}
                  ajuda="Quanto a loja fatura num mês típico. Quando houver vendas registradas, você poderá usar a média real."
                />
                <input type="hidden" name="pecas_previstas_mes" value={pecas} />
                <input type="hidden" name="valor_fixo_por_peca_centavos" value={valorPeca} />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  rotulo="Peças vendidas por mês (previsão)"
                  name="pecas_previstas_mes"
                  inputMode="numeric"
                  value={pecas}
                  onChange={(e) => setPecas(e.target.value)}
                  erro={erro("pecas_previstas_mes")}
                  ajuda={valorPecaCalculado !== null ? `Calculado: ${formatarMoeda(fixas)} ÷ ${pecas} = ${formatarMoeda(valorPecaCalculado)} por peça` : undefined}
                />
                <CampoMoeda
                  rotulo="Valor fixo por peça (opcional)"
                  name="valor_fixo_por_peca_centavos"
                  valor={valorPeca}
                  aoMudar={setValorPeca}
                  erro={erro("valor_fixo_por_peca_centavos")}
                  placeholder={valorPecaCalculado !== null ? centavosParaTexto(valorPecaCalculado) : ""}
                  ajuda="Deixe em branco para usar o valor calculado. Se digitar, este valor vale para todas as peças."
                />
                <input type="hidden" name="faturamento_referencia_centavos" value={faturamento} />
              </div>
            )}
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoCartao titulo="Margem e imposto" descricao="A margem padrão vale para as peças sem margem própria." />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <CampoPercentual rotulo="Margem de lucro desejada" name="margem_padrao" valor={margem} aoMudar={setMargem} obrigatorio erro={erro("margem_padrao")} />
            <CampoPercentual
              rotulo="Tolerância acima da margem"
              name="tolerancia_margem"
              valor={tolerancia}
              aoMudar={setTolerancia}
              obrigatorio
              erro={erro("tolerancia_margem")}
              ajuda="Até margem + tolerância a peça fica como &quot;Preço saudável&quot;."
            />
            <CampoPercentual
              rotulo="Imposto sobre a venda"
              name="aliquota_imposto_venda"
              valor={imposto}
              aoMudar={setImposto}
              erro={erro("aliquota_imposto_venda")}
              ajuda="Ex.: alíquota do Simples Nacional. Incide sobre o preço de venda, não sobre o custo."
            />
          </div>
        </Cartao>

        {!estado.ok && !estado.campos && <Aviso tipo="erro">{estado.erro}</Aviso>}
        <div className="flex justify-end">
          <Botao type="submit" carregando={salvando}>
            <Save size={16} aria-hidden /> Salvar configurações
          </Botao>
        </div>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Cartao>
          <CabecalhoCartao titulo="Resumo do cálculo" descricao="Atualiza enquanto você digita. Só é gravado ao salvar." />
          <div className="flex flex-col gap-2 p-5">
            <ValorCalculado rotulo="Despesas fixas por mês" valor={formatarMoeda(fixas)} formula="Soma das despesas fixas ativas convertidas para mês (anual ÷ 12, trimestral ÷ 3, semanal × 52 ÷ 12)" />
            {metodo === "percentual" ? (
              <ValorCalculado
                rotulo="Rateio fixo (RF)"
                valor={ctx.rateio.rf === null ? "—" : formatarPercentual(ctx.rateio.rf.toNumber())}
                formula="Despesas fixas mensais ÷ faturamento de referência"
              />
            ) : (
              <ValorCalculado
                rotulo={ctx.rateio.manual ? "Valor por peça (digitado)" : "Valor por peça"}
                valor={ctx.rateio.valorPorPecaCentavos === null ? "—" : formatarMoeda(arredondarCentavos(ctx.rateio.valorPorPecaCentavos))}
                formula={ctx.rateio.manual ? "Valor digitado por você" : "Despesas fixas mensais ÷ peças previstas"}
              />
            )}
            <ValorCalculado
              rotulo="Despesas variáveis (DV)"
              valor={formatarPercentual(ctx.dv.toNumber())}
              formula={ctx.taxas.length ? ctx.taxas.map((t) => `${t.origem}: ${formatarPercentual(t.percentual)}`).join(" + ") : "Nenhuma taxa cadastrada"}
            />
            {ctx.taxaFixaVendaCentavos > 0 && (
              <ValorCalculado rotulo="Taxa fixa por venda" valor={formatarMoeda(ctx.taxaFixaVendaCentavos)} formula={`Forma de pagamento padrão (${formaPadrao?.nome}). Entra no custo de cada peça.`} />
            )}
            {!formaPadrao && (
              <Aviso tipo="info">
                Nenhuma forma de pagamento marcada como padrão: o preço sugerido não inclui taxa de cartão. Marque uma em Taxas e canais.
              </Aviso>
            )}
            {ctx.rateio.rf === null && metodo === "percentual" && (
              <Aviso tipo="alerta">Informe o faturamento de referência para incluir as despesas fixas no preço.</Aviso>
            )}
            <div className="mt-2 rounded-xl border border-dashed border-caramelo p-3 text-sm">
              <p className="text-xs text-texto-suave">Exemplo: peça com custo de R$ 100,00</p>
              <p className="mt-1">
                Preço sugerido: <strong className="numeros font-serif text-xl text-marrom">{formatarMoeda(exemplo.centavos.precoSugerido)}</strong>
              </p>
              {exemplo.centavos.precoSugerido === null && <p className="mt-1 text-xs text-erro">{exemplo.motivos.find((m) => !m.startsWith("Preço praticado")) ?? ""}</p>}
            </div>
          </div>
        </Cartao>
      </aside>
    </form>
  );
}
