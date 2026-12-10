"use client";

import { CalendarCheck, ChevronLeft, ChevronRight, History, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useResultadoAcao } from "@/components/comum/usar-resultado";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { Campo, CampoMoeda, CLASSE_ENTRADA, Selecao, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import type { ResultadoAcao } from "@/lib/acoes";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import {
  FORMAS_PAGAMENTO_CONTA,
  ROTULO_SITUACAO,
  SITUACOES,
  filtrarContas,
  ordenarContas,
  restanteConta,
  resumirContas,
  rotuloForma,
  situacaoConta,
  tomConta,
  type ContaPagar,
  type PagamentoConta,
  type SituacaoConta,
} from "@/lib/despesas/contas";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { deslocarMes, nomeDoMes } from "@/lib/relatorios/periodo";
import { estornarPagamentoConta, excluirConta, gerarContasDoMes, registrarPagamentoConta, salvarConta } from "./acoes";

export interface ContaDaLista extends ContaPagar {
  despesa_id: string | null;
  categoria_id: string | null;
  observacoes: string | null;
}

export type PeriodoContas = "mes" | "vencidas" | "proximos";

const COR_SELO: Record<SituacaoConta, string> = {
  paga: "bg-status-dentro/15 text-status-dentro",
  parcial: "bg-status-abaixo/15 text-status-abaixo",
  atrasada: "bg-status-prejuizo/15 text-status-prejuizo",
  vence_hoje: "bg-status-abaixo/20 text-status-abaixo",
  a_vencer: "bg-creme text-texto-suave",
};
const COR_VALOR = { erro: "text-status-prejuizo", alerta: "text-status-abaixo", ok: "text-status-dentro", neutro: "text-texto" } as const;
const dataBR = (dia: string) => formatarData(`${dia}T12:00:00`);

function FormConta({ conta, mes, categorias, aoTerminar }: { conta: ContaDaLista | null; mes: string; categorias: LinhaCategoria[]; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao, FormData>(salvarConta, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {conta && <input type="hidden" name="id" value={conta.id} />}
      <Campo rotulo="Descrição" name="descricao" defaultValue={conta?.descricao} obrigatorio erro={erro("descricao")} classeEnvoltorio="sm:col-span-2" placeholder="Ex.: Conta de luz" />
      <CampoMoeda rotulo="Valor" name="valor_centavos" valorInicial={centavosParaTexto(conta?.valor_centavos ?? null)} obrigatorio erro={erro("valor_centavos")} />
      <Campo rotulo="Vencimento" name="vencimento" type="date" defaultValue={conta?.vencimento ?? `${mes}-10`} obrigatorio erro={erro("vencimento")} />
      <Selecao rotulo="Categoria" name="categoria_id" defaultValue={conta?.categoria_id ?? ""} classeEnvoltorio="sm:col-span-2">
        <option value="">Sem categoria</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </Selecao>
      <Campo rotulo="Observações" name="observacoes" defaultValue={conta?.observacoes ?? ""} classeEnvoltorio="sm:col-span-2" />
      {conta?.despesa_id && <p className="text-xs text-texto-suave sm:col-span-2">Mudar o valor aqui vale só para este mês. Para os próximos, edite a despesa.</p>}
      {conta && conta.pago_centavos > 0 && <p className="text-xs text-texto-suave sm:col-span-2">Já foram pagos {formatarMoeda(conta.pago_centavos)}: o valor não pode ficar abaixo disso.</p>}
      {!estado.ok && !estado.campos && <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando}>
          Salvar
        </Botao>
      </div>
    </form>
  );
}

/** Pagamento integral ou parcial. A chave é criada ao abrir: dois cliques gravam um pagamento só. */
function FormPagamento({ conta, hoje, aoTerminar }: { conta: ContaDaLista; hoje: string; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao, FormData>(registrarPagamentoConta, { ok: true });
  const [chave] = useState(() => crypto.randomUUID());
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  const resta = restanteConta(conta);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      <input type="hidden" name="chave" value={chave} />
      <input type="hidden" name="conta_id" value={conta.id} />
      <div className="rounded-lg bg-creme/60 p-3 text-sm sm:col-span-2">
        <p className="font-semibold">{conta.descricao}</p>
        <p className="text-texto-suave">
          Vencimento {dataBR(conta.vencimento)} · Valor {formatarMoeda(conta.valor_centavos)}
          {conta.pago_centavos > 0 && ` · Já pago ${formatarMoeda(conta.pago_centavos)}`}
        </p>
        <p className="mt-1 numeros text-lg font-bold">Falta pagar {formatarMoeda(resta)}</p>
      </div>
      <CampoMoeda rotulo="Valor pago" name="valor_centavos" valorInicial={centavosParaTexto(resta)} obrigatorio erro={erro("valor_centavos")} ajuda="Menos que o total deixa a conta parcialmente paga." />
      <Campo rotulo="Data do pagamento" name="data" type="date" defaultValue={hoje} max={hoje} obrigatorio erro={erro("data")} />
      <Selecao rotulo="Forma" name="forma" defaultValue="pix" erro={erro("forma")} classeEnvoltorio="sm:col-span-2">
        {FORMAS_PAGAMENTO_CONTA.map((f) => (
          <option key={f.valor} value={f.valor}>
            {f.rotulo}
          </option>
        ))}
      </Selecao>
      <Campo rotulo="Observação (opcional)" name="observacao" classeEnvoltorio="sm:col-span-2" maxLength={300} erro={erro("observacao")} />
      {!estado.ok && !estado.campos && <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Botao variante="secundario" onClick={aoTerminar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando}>
          Registrar pagamento
        </Botao>
      </div>
    </form>
  );
}

function HistoricoPagamentos({ conta, pagamentos, pendente, aoEstornar }: { conta: ContaDaLista; pagamentos: PagamentoConta[]; pendente: boolean; aoEstornar: (p: PagamentoConta) => void }) {
  const estornos = new Map(pagamentos.filter((p) => p.tipo === "estorno").map((p) => [p.estorno_de, p]));
  const lista = pagamentos.filter((p) => p.tipo === "pagamento");
  return (
    <div className="space-y-3 text-sm">
      <p className="text-texto-suave">
        {conta.descricao} · vencimento {dataBR(conta.vencimento)} · pago {formatarMoeda(conta.pago_centavos)} de {formatarMoeda(conta.valor_centavos)}
      </p>
      {lista.length === 0 ? (
        <p className="text-texto-suave">Nenhum pagamento registrado.</p>
      ) : (
        <ul className="divide-y divide-linha rounded-lg border border-linha">
          {lista.map((p) => {
            const e = estornos.get(p.id);
            return (
              <li key={p.id} className="flex items-start gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className={`numeros font-semibold ${e ? "line-through opacity-60" : "text-status-dentro"}`}>{formatarMoeda(p.valor_centavos)}</p>
                  <p className="text-xs text-texto-suave">{["Pago em " + dataBR(p.data), rotuloForma(p.forma), p.observacao].filter(Boolean).join(" · ")}</p>
                  {e && (
                    <p className="text-xs text-status-prejuizo">
                      Estornado em {formatarData(e.criado_em)}: {e.observacao}
                    </p>
                  )}
                </div>
                {!e && (
                  <Botao variante="fantasma" tamanho="sm" disabled={pendente} onClick={() => aoEstornar(p)} aria-label={`Estornar pagamento de ${formatarMoeda(p.valor_centavos)}`}>
                    <Undo2 size={14} aria-hidden /> Estornar
                  </Botao>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-texto-suave">Pagamento lançado errado? Estorne com o motivo e registre o certo. Nada é apagado.</p>
    </div>
  );
}

type Janela = { tipo: "conta"; conta: ContaDaLista | null } | { tipo: "pagar"; conta: ContaDaLista } | { tipo: "historico"; conta: ContaDaLista } | null;

/** Contas do mês: lançar a partir das despesas, registrar pagamentos e ver o que está vencido. */
export function ContasDoMes({
  mes,
  periodo,
  hoje,
  contas,
  pagamentos,
  pagamentosDisponivel,
  categorias,
  disponivel,
  despesasAtivas,
  abrirNova = false,
  foco = null,
  abrirPagamento = null,
}: {
  mes: string;
  periodo: PeriodoContas;
  hoje: string;
  contas: ContaDaLista[];
  pagamentos: PagamentoConta[];
  pagamentosDisponivel: boolean;
  categorias: LinhaCategoria[];
  disponivel: boolean;
  despesasAtivas: number;
  /** Atalho "Registrar despesa" do Início: já abre a conta avulsa. */
  abrirNova?: boolean;
  /** Vindo da agenda: destaca esta conta. */
  foco?: string | null;
  /** Vindo da agenda: já abre o pagamento desta conta. */
  abrirPagamento?: string | null;
}) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [janela, setJanela] = useState<Janela>(() => {
    const alvo = abrirPagamento ? contas.find((c) => c.id === abrirPagamento) : undefined;
    if (alvo && pagamentosDisponivel && restanteConta(alvo) > 0) return { tipo: "pagar", conta: alvo };
    return abrirNova && disponivel ? { tipo: "conta", conta: null } : null;
  });
  const [situacao, setSituacao] = useState<SituacaoConta | "">("");
  const [categoria, setCategoria] = useState("");
  const destaque = foco ?? abrirPagamento;

  useEffect(() => {
    if (destaque) document.getElementById(`conta-${destaque}`)?.scrollIntoView({ block: "center" });
  }, [destaque]);

  const porCategoria = filtrarContas(contas, { categoria }, hoje);
  const r = resumirContas(porCategoria, hoje);
  const lista = ordenarContas(filtrarContas(porCategoria, { situacao }, hoje), hoje);
  const pagsPorConta = new Map<string, PagamentoConta[]>();
  for (const p of pagamentos) pagsPorConta.set(p.conta_id, [...(pagsPorConta.get(p.conta_id) ?? []), p]);
  const nomeCat = new Map(categorias.map((c) => [c.id, c.nome]));

  const executar = (fn: () => Promise<ResultadoAcao>) =>
    iniciar(async () => {
      const x = await fn();
      notificar(x.ok ? { tipo: "sucesso", texto: x.mensagem ?? "Pronto." } : { tipo: "erro", texto: x.erro });
      router.refresh();
    });
  const fechar = () => {
    setJanela(null);
    router.refresh();
  };

  const link = (p: Partial<{ mes: string; periodo: PeriodoContas }>) => {
    const per = p.periodo ?? periodo;
    return `/despesas?mes=${p.mes ?? mes}${per !== "mes" ? `&periodo=${per}` : ""}`;
  };
  const tituloPeriodo = periodo === "vencidas" ? "Contas vencidas" : periodo === "proximos" ? "Próximos 30 dias" : `Contas de ${nomeDoMes(mes)}`;
  const rotuloTotal = periodo === "mes" ? "Total do mês" : "Total";

  return (
    <Cartao className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha p-4">
        <div className="flex items-center gap-1">
          {periodo === "mes" && (
            <Link href={link({ mes: deslocarMes(mes, -1) })} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label="Mês anterior">
              <ChevronLeft size={18} aria-hidden />
            </Link>
          )}
          <h2 className="min-w-44 text-center font-serif text-xl font-semibold text-marrom">{tituloPeriodo}</h2>
          {periodo === "mes" && (
            <Link href={link({ mes: deslocarMes(mes, 1) })} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label="Próximo mês">
              <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </div>
        {disponivel && (
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" carregando={pendente} onClick={() => executar(() => gerarContasDoMes(mes))} disabled={despesasAtivas === 0 || periodo !== "mes"}>
              <CalendarCheck size={16} aria-hidden /> Lançar despesas do mês
            </Botao>
            <Botao variante="secundario" onClick={() => setJanela({ tipo: "conta", conta: null })}>
              <Plus size={16} aria-hidden /> Conta avulsa
            </Botao>
          </div>
        )}
      </div>

      {!disponivel ? (
        <div className="p-4">
          <Aviso tipo="info" titulo="Contas a pagar ainda não ativadas">
            Rode a atualização do banco <code>20261206000010_p2_operacao.sql</code> no Supabase para lançar as contas do mês, marcar o que foi pago e ver o que está atrasado.
          </Aviso>
        </div>
      ) : (
        <>
          {!pagamentosDisponivel && (
            <div className="border-b border-linha p-4">
              <Aviso tipo="info" titulo="Pagamentos ainda não ativados">
                Rode a atualização <code>20261208000012_pagamentos_contas.sql</code> no Supabase para registrar pagamentos (inteiros ou em partes), com data, forma e estorno.
              </Aviso>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-b border-linha p-4 sm:grid-cols-4 sm:p-5">
            <Numero rotulo={rotuloTotal} valor={formatarMoeda(r.totalCentavos)} />
            <Numero rotulo="Já pago" valor={formatarMoeda(r.pagoCentavos)} tom={r.pagoCentavos > 0 ? "ok" : "neutro"} />
            <Numero rotulo="Falta pagar" valor={formatarMoeda(r.aPagarCentavos)} tom={r.aPagarCentavos > 0 ? "alerta" : "neutro"} detalhe={r.vencendo ? `${formatarMoeda(r.vencendoCentavos)} vence em até 3 dias` : undefined} />
            <Numero
              rotulo={r.atrasadas ? `Atrasadas (${r.atrasadas})` : "Atrasadas"}
              valor={formatarMoeda(r.atrasadoCentavos)}
              tom={r.atrasadas > 0 ? "erro" : "neutro"}
              detalhe={r.atrasadas === 0 ? "Nada vencido" : undefined}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-linha px-4 py-3">
            <div className="flex rounded-lg border border-linha p-0.5" role="group" aria-label="Período">
              {(
                [
                  ["mes", "Mês"],
                  ["vencidas", "Vencidas"],
                  ["proximos", "Próximos 30 dias"],
                ] as const
              ).map(([v, rot]) => (
                <Link key={v} href={link({ periodo: v })} aria-current={periodo === v ? "page" : undefined} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${periodo === v ? "bg-marrom text-creme" : "text-texto-suave hover:text-texto"}`}>
                  {rot}
                </Link>
              ))}
            </div>
            <select className={`${CLASSE_ENTRADA} w-auto!`} value={situacao} onChange={(e) => setSituacao(e.target.value as SituacaoConta | "")} aria-label="Filtrar por situação">
              <option value="">Todas as situações</option>
              {SITUACOES.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_SITUACAO[s]}
                </option>
              ))}
            </select>
            <select className={`${CLASSE_ENTRADA} w-auto!`} value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoria">
              <option value="">Todas as categorias</option>
              <option value="sem">Sem categoria</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>

          {lista.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">
              {contas.length > 0
                ? "Nenhuma conta com esses filtros."
                : periodo !== "mes"
                  ? "Nenhuma conta aqui. 🎉"
                  : despesasAtivas > 0
                    ? "Nenhuma conta lançada neste mês. Toque em “Lançar despesas do mês” para trazer aluguel, salários e as outras despesas, cada uma com seu vencimento."
                    : "Cadastre as despesas da loja abaixo para lançar as contas de cada mês."}
            </p>
          ) : (
            <ul className="divide-y divide-linha">
              {lista.map((c) => {
                const s = situacaoConta(c, hoje);
                const tom = tomConta(c, hoje);
                const resta = restanteConta(c);
                const vencida = resta > 0 && c.vencimento < hoje;
                const temPags = (pagsPorConta.get(c.id) ?? []).length > 0;
                return (
                  <li key={c.id} id={`conta-${c.id}`} className={`px-4 py-3 sm:flex sm:items-center sm:gap-3 ${destaque === c.id ? "bg-caramelo/10 ring-2 ring-inset ring-caramelo" : ""}`}>
                    <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`font-semibold ${s === "paga" ? "text-texto-suave" : ""}`}>{c.descricao}</p>
                        <p className="text-xs text-texto-suave">
                          {s === "paga" ? `Pago em ${c.pago_em ? dataBR(c.pago_em) : "—"} · venceu ${dataBR(c.vencimento)}` : `${vencida ? "Venceu" : "Vence"} ${dataBR(c.vencimento)}`}
                          {s === "parcial" && ` · pago ${formatarMoeda(c.pago_centavos)} de ${formatarMoeda(c.valor_centavos)}`}
                          {c.categoria_id && nomeCat.has(c.categoria_id) && ` · ${nomeCat.get(c.categoria_id)}`}
                          {!c.despesa_id && " · avulsa"}
                        </p>
                      </div>
                      <Valor className="sm:hidden" tom={tom} resta={resta} conta={c} />
                    </div>
                    <div className="mt-2 flex items-center gap-2 sm:mt-0">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COR_SELO[s]}`}>{s === "parcial" && vencida ? "Parcial · vencido" : ROTULO_SITUACAO[s]}</span>
                      <Valor className="hidden w-32 sm:block" tom={tom} resta={resta} conta={c} />
                      <div className="ml-auto flex items-center gap-1">
                        {resta > 0 && pagamentosDisponivel && (
                          <Botao tamanho="sm" className="h-11" disabled={pendente} onClick={() => setJanela({ tipo: "pagar", conta: c })}>
                            Pagar
                          </Botao>
                        )}
                        {temPags && (
                          <button type="button" onClick={() => setJanela({ tipo: "historico", conta: c })} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label={`Pagamentos de ${c.descricao}`}>
                            <History size={16} aria-hidden />
                          </button>
                        )}
                        <button type="button" onClick={() => setJanela({ tipo: "conta", conta: c })} className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme" aria-label={`Editar ${c.descricao}`}>
                          <Pencil size={15} aria-hidden />
                        </button>
                        {!temPags && (
                          <button
                            type="button"
                            disabled={pendente}
                            onClick={() => window.confirm(`Excluir a conta "${c.descricao}"?${c.despesa_id ? " Ela volta se você lançar as despesas do mês de novo." : ""}`) && executar(() => excluirConta(c.id))}
                            className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme hover:text-status-prejuizo"
                            aria-label={`Excluir ${c.descricao}`}
                          >
                            <Trash2 size={15} aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <Dialogo
        aberto={janela !== null}
        aoFechar={fechar}
        titulo={janela?.tipo === "pagar" ? "Registrar pagamento" : janela?.tipo === "historico" ? "Pagamentos da conta" : janela?.conta ? "Editar conta" : "Conta avulsa"}
        largura="sm:max-w-lg"
      >
        {janela?.tipo === "conta" && <FormConta key={janela.conta?.id ?? "nova"} conta={janela.conta} mes={mes} categorias={categorias} aoTerminar={fechar} />}
        {janela?.tipo === "pagar" && <FormPagamento key={janela.conta.id} conta={janela.conta} hoje={hoje} aoTerminar={fechar} />}
        {janela?.tipo === "historico" && (
          <HistoricoPagamentos
            conta={contas.find((c) => c.id === janela.conta.id) ?? janela.conta}
            pagamentos={pagsPorConta.get(janela.conta.id) ?? []}
            pendente={pendente}
            aoEstornar={(p) => {
              const motivo = window.prompt(`Estornar o pagamento de ${formatarMoeda(p.valor_centavos)} de ${dataBR(p.data)}? Ele continua no histórico. Motivo:`);
              if (motivo?.trim()) executar(() => estornarPagamentoConta(p.id, motivo));
            }}
          />
        )}
      </Dialogo>
    </Cartao>
  );
}

/** Valor em destaque: o que falta (cor pela urgência); quitada mostra o total em verde. */
function Valor({ conta, resta, tom, className = "" }: { conta: ContaDaLista; resta: number; tom: keyof typeof COR_VALOR; className?: string }) {
  return (
    <span className={`numeros shrink-0 text-right ${className}`}>
      <span className={`block text-lg font-bold leading-tight ${COR_VALOR[tom]}`}>{formatarMoeda(resta > 0 ? resta : conta.valor_centavos)}</span>
      {resta > 0 && conta.pago_centavos > 0 && <span className="block text-xs text-texto-suave">de {formatarMoeda(conta.valor_centavos)}</span>}
    </span>
  );
}

function Numero({ rotulo, valor, tom = "neutro", detalhe }: { rotulo: string; valor: string; tom?: keyof typeof COR_VALOR; detalhe?: string }) {
  const cor = tom === "neutro" ? "text-marrom" : COR_VALOR[tom];
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-texto-suave">{rotulo}</p>
      <p className={`numeros mt-1 font-serif text-2xl font-bold leading-tight sm:text-3xl ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-texto-suave">{detalhe}</p>}
    </div>
  );
}
