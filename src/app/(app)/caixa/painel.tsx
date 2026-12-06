"use client";

import { Banknote, CheckCircle2, ChevronLeft, ChevronRight, CreditCard, QrCode, Ticket, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { CampoMoeda, centavosParaTexto } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import { resumirCaixa } from "@/lib/caixa/resumo";
import type { DadosCaixa } from "@/lib/dados/caixa";
import { formatarData, formatarDataHora, formatarMoeda, reaisParaCentavos } from "@/lib/formatos";
import { normalizarBusca } from "@/lib/texto";
import { fecharCaixa } from "./acoes";

const outroDia = (dia: string, delta: number) => new Date(Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10) + delta)).toISOString().slice(0, 10);
/** Texto em reais → centavos; vazio = 0; inválido ou negativo = NaN. */
const reais = (t: string) => {
  if (!t.trim()) return 0;
  const c = reaisParaCentavos(t);
  return c === null || c < 0 ? NaN : c;
};

function icone(forma: string) {
  const n = normalizarBusca(forma);
  if (n.includes("pix")) return QrCode;
  if (n.includes("dinheiro")) return Banknote;
  if (n.includes("vale")) return Ticket;
  if (n.includes("credito") || n.includes("debito") || n.includes("cartao")) return CreditCard;
  return Wallet;
}

export function PainelCaixa({ dia, hoje, dados }: { dia: string; hoje: string; dados: DadosCaixa }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const f = dados.fechamento;
  const [abertura, setAbertura] = useState(centavosParaTexto(f?.abertura_centavos ?? null));
  const [retiradas, setRetiradas] = useState(centavosParaTexto(f?.retiradas_centavos ?? null));
  const [contado, setContado] = useState(centavosParaTexto(f?.contado_dinheiro_centavos ?? null));
  const [observacoes, setObservacoes] = useState(f?.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);

  const ab = reais(abertura);
  const ret = reais(retiradas);
  const cont = contado.trim() ? reais(contado) : null;
  const r = resumirCaixa({ pagamentos: dados.pagamentos, reembolsos: dados.reembolsos, vendas: dados.vendas, aberturaCentavos: Number.isNaN(ab) ? 0 : ab, retiradasCentavos: Number.isNaN(ret) ? 0 : ret });
  const diferenca = cont === null || Number.isNaN(cont) ? null : cont - r.esperadoDinheiroCentavos;

  const salvar = () => {
    setErro(null);
    if ([ab, ret].some(Number.isNaN) || cont === null || Number.isNaN(cont)) return setErro("Preencha o dinheiro contado na gaveta (use 0 se não houver).");
    iniciar(async () => {
      const x = await fecharCaixa({ dia, abertura_centavos: ab, retiradas_centavos: ret, contado_dinheiro_centavos: cont, observacoes });
      if (!x.ok) return setErro(x.erro);
      notificar({ tipo: "sucesso", texto: x.mensagem ?? "Caixa fechado." });
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/caixa?dia=${outroDia(dia, -1)}`} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label="Dia anterior">
          <ChevronLeft size={18} aria-hidden />
        </Link>
        <p className="text-center font-serif text-2xl font-semibold text-marrom">{dia === hoje ? "Hoje" : formatarData(`${dia}T12:00:00`)}</p>
        {dia < hoje ? (
          <Link href={`/caixa?dia=${outroDia(dia, 1)}`} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label="Próximo dia">
            <ChevronRight size={18} aria-hidden />
          </Link>
        ) : (
          <span className="size-11" />
        )}
      </div>

      {!dados.disponivel && (
        <Aviso tipo="info" titulo="Fechamento ainda não ativado">
          Dá para conferir os valores, mas para salvar o fechamento, rode a atualização do banco <code>20261206000010_p2_operacao.sql</code> no Supabase.
        </Aviso>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao className="p-5">
          <h2 className="mb-1 font-serif text-xl font-semibold text-marrom">O que entrou</h2>
          <p className="mb-4 text-sm text-texto-suave">
            {r.vendas} venda(s) concluída(s) · <strong className="numeros text-texto">{formatarMoeda(r.recebidoCentavos)}</strong> recebidos
          </p>
          {r.formas.length === 0 && r.valeUsadoCentavos === 0 ? (
            <p className="rounded-xl border border-dashed border-linha p-6 text-center text-sm text-texto-suave">Nenhuma venda neste dia.</p>
          ) : (
            <ul className="space-y-2">
              {r.formas.map((l) => {
                const Icone = icone(l.forma);
                return (
                  <li key={l.forma} className="flex items-center gap-3 rounded-xl bg-creme/60 px-3 py-3">
                    <Icone size={20} aria-hidden className="shrink-0 text-texto-suave" />
                    <span className="min-w-0 flex-1 font-semibold">
                      {l.forma}
                      {l.saiuCentavos > 0 && <span className="block text-xs font-normal text-texto-suave">Entrou {formatarMoeda(l.entrouCentavos)} · devolvido {formatarMoeda(l.saiuCentavos)}</span>}
                    </span>
                    <span className="numeros font-serif text-xl font-semibold">{formatarMoeda(l.liquidoCentavos)}</span>
                  </li>
                );
              })}
              {r.valeUsadoCentavos > 0 && (
                <li className="flex items-center gap-3 rounded-xl border border-dashed border-linha px-3 py-3 text-texto-suave">
                  <Ticket size={20} aria-hidden className="shrink-0" />
                  <span className="flex-1">
                    Pago com vale-troca
                    <span className="block text-xs">Crédito de devolução: não é dinheiro novo</span>
                  </span>
                  <span className="numeros">{formatarMoeda(r.valeUsadoCentavos)}</span>
                </li>
              )}
            </ul>
          )}
          {r.devolvidoCentavos > 0 && <p className="mt-3 text-sm text-texto-suave">Devolvido para clientes (trocas e devoluções): {formatarMoeda(r.devolvidoCentavos)}.</p>}
        </Cartao>

        <Cartao className="p-5">
          <h2 className="mb-1 font-serif text-xl font-semibold text-marrom">Conferir a gaveta</h2>
          <p className="mb-4 text-sm text-texto-suave">Conte as notas e moedas e compare com o que o sistema espera. Retiradas são sangrias ou pagamentos feitos com o dinheiro da gaveta.</p>
          <div className="grid grid-cols-2 gap-3">
            <CampoMoeda rotulo="Troco inicial" valor={abertura} aoMudar={setAbertura} placeholder="0,00" />
            <CampoMoeda rotulo="Retiradas do dia" valor={retiradas} aoMudar={setRetiradas} placeholder="0,00" />
          </div>
          <dl className="my-4 space-y-1 rounded-xl bg-creme/60 p-3 text-sm">
            <Linha rotulo="Troco inicial" valor={formatarMoeda(Number.isNaN(ab) ? 0 : ab)} />
            <Linha rotulo="+ Recebido em dinheiro" valor={formatarMoeda(r.dinheiroRecebidoCentavos)} />
            {r.dinheiroDevolvidoCentavos > 0 && <Linha rotulo="− Devolvido em dinheiro" valor={formatarMoeda(r.dinheiroDevolvidoCentavos)} />}
            {ret > 0 && <Linha rotulo="− Retiradas" valor={formatarMoeda(ret)} />}
            <Linha rotulo="= Deveria ter na gaveta" valor={formatarMoeda(r.esperadoDinheiroCentavos)} forte />
          </dl>
          <CampoMoeda rotulo="Dinheiro contado agora" valor={contado} aoMudar={setContado} placeholder="0,00" />
          {diferenca !== null && (
            <p className={`mt-3 rounded-xl p-3 text-center font-semibold ${diferenca === 0 ? "bg-status-dentro/15 text-status-dentro" : "bg-status-prejuizo/10 text-status-prejuizo"}`} role="status">
              {diferenca === 0 ? "Bateu certinho." : diferenca > 0 ? `Sobrou ${formatarMoeda(diferenca)}.` : `Faltou ${formatarMoeda(-diferenca)}.`}
            </p>
          )}
          <label className="mt-3 block text-sm font-semibold">
            Observações
            <textarea className="mt-1 w-full rounded-lg border border-linha bg-papel p-3 text-base font-normal" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: troco para amanhã, retirada para o motoboy" />
          </label>
          {erro && (
            <p className="mt-2 text-sm font-semibold text-erro" role="alert">
              {erro}
            </p>
          )}
          <Botao className="mt-4 h-12 w-full" onClick={salvar} carregando={pendente} disabled={!dados.disponivel}>
            {f ? "Atualizar fechamento" : "Fechar o caixa"}
          </Botao>
          {f && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-texto-suave">
              <CheckCircle2 size={14} aria-hidden className="text-status-dentro" /> Fechado em {formatarDataHora(f.atualizado_em)}
              {f.diferenca_centavos !== 0 && ` · diferença de ${formatarMoeda(f.diferenca_centavos)}`}
            </p>
          )}
        </Cartao>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${forte ? "border-t border-linha pt-1 font-semibold" : "text-texto-suave"}`}>
      <dt>{rotulo}</dt>
      <dd className="numeros">{valor}</dd>
    </div>
  );
}
