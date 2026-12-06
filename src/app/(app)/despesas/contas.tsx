"use client";

import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useTransition, useState } from "react";
import { useResultadoAcao } from "@/components/comum/usar-resultado";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import {
  Campo,
  CampoMoeda,
  Selecao,
  centavosParaTexto,
} from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import type { ResultadoAcao } from "@/lib/acoes";
import type { LinhaCategoria } from "@/lib/dados/mapeadores";
import {
  ROTULO_SITUACAO,
  ordenarContas,
  resumirContas,
  situacaoConta,
  type ContaPagar,
  type SituacaoConta,
} from "@/lib/despesas/contas";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import { deslocarMes, nomeDoMes } from "@/lib/relatorios/periodo";
import {
  excluirConta,
  gerarContasDoMes,
  marcarConta,
  salvarConta,
} from "./acoes";

export interface ContaDaLista extends ContaPagar {
  despesa_id: string | null;
  categoria_id: string | null;
  observacoes: string | null;
}

const COR: Record<SituacaoConta, string> = {
  paga: "bg-status-dentro/15 text-status-dentro",
  atrasada: "bg-status-prejuizo/15 text-status-prejuizo",
  vence_hoje: "bg-status-abaixo/20 text-status-abaixo",
  proxima: "bg-status-abaixo/10 text-status-abaixo",
  a_vencer: "bg-creme text-texto-suave",
};

function FormConta({
  conta,
  mes,
  categorias,
  aoTerminar,
}: {
  conta: ContaDaLista | null;
  mes: string;
  categorias: LinhaCategoria[];
  aoTerminar: () => void;
}) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao, FormData>(
    salvarConta,
    { ok: true },
  );
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {conta && <input type="hidden" name="id" value={conta.id} />}
      <Campo
        rotulo="Descrição"
        name="descricao"
        defaultValue={conta?.descricao}
        obrigatorio
        erro={erro("descricao")}
        classeEnvoltorio="sm:col-span-2"
        placeholder="Ex.: Conta de luz"
      />
      <CampoMoeda
        rotulo="Valor"
        name="valor_centavos"
        valorInicial={centavosParaTexto(conta?.valor_centavos ?? null)}
        obrigatorio
        erro={erro("valor_centavos")}
      />
      <Campo
        rotulo="Vencimento"
        name="vencimento"
        type="date"
        defaultValue={conta?.vencimento ?? `${mes}-10`}
        obrigatorio
        erro={erro("vencimento")}
      />
      <Selecao
        rotulo="Categoria"
        name="categoria_id"
        defaultValue={conta?.categoria_id ?? ""}
        classeEnvoltorio="sm:col-span-2"
      >
        <option value="">Sem categoria</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </Selecao>
      <Campo
        rotulo="Observações"
        name="observacoes"
        defaultValue={conta?.observacoes ?? ""}
        classeEnvoltorio="sm:col-span-2"
      />
      {conta?.despesa_id && (
        <p className="text-xs text-texto-suave sm:col-span-2">
          Mudar o valor aqui vale só para este mês. Para os próximos, edite a
          despesa.
        </p>
      )}
      {!estado.ok && !estado.campos && (
        <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>
      )}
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

/** Contas do mês: lançar a partir das despesas, marcar como paga e ver o que está atrasado. */
export function ContasDoMes({
  mes,
  hoje,
  contas,
  categorias,
  disponivel,
  despesasAtivas,
  abrirNova = false,
}: {
  mes: string;
  hoje: string;
  contas: ContaDaLista[];
  categorias: LinhaCategoria[];
  disponivel: boolean;
  despesasAtivas: number;
  /** Atalho "Registrar despesa" do Início: já abre a conta avulsa. */
  abrirNova?: boolean;
}) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [dialogo, setDialogo] = useState<{
    aberto: boolean;
    conta: ContaDaLista | null;
  }>({ aberto: abrirNova && disponivel, conta: null });
  const r = resumirContas(contas, hoje);
  const lista = ordenarContas(contas, hoje);

  const executar = (fn: () => Promise<ResultadoAcao>) =>
    iniciar(async () => {
      const x = await fn();
      notificar(
        x.ok
          ? { tipo: "sucesso", texto: x.mensagem ?? "Pronto." }
          : { tipo: "erro", texto: x.erro },
      );
      router.refresh();
    });

  const navegar = (delta: number) => `/despesas?mes=${deslocarMes(mes, delta)}`;

  return (
    <Cartao className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha p-4">
        <div className="flex items-center gap-1">
          <Link
            href={navegar(-1)}
            className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={18} aria-hidden />
          </Link>
          <h2 className="min-w-44 text-center font-serif text-xl font-semibold text-marrom">
            Contas de {nomeDoMes(mes)}
          </h2>
          <Link
            href={navegar(1)}
            className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme"
            aria-label="Próximo mês"
          >
            <ChevronRight size={18} aria-hidden />
          </Link>
        </div>
        {disponivel && (
          <div className="flex flex-wrap gap-2">
            <Botao
              variante="secundario"
              carregando={pendente}
              onClick={() => executar(() => gerarContasDoMes(mes))}
              disabled={despesasAtivas === 0}
            >
              <CalendarCheck size={16} aria-hidden /> Lançar despesas do mês
            </Botao>
            <Botao
              variante="secundario"
              onClick={() => setDialogo({ aberto: true, conta: null })}
            >
              <Plus size={16} aria-hidden /> Conta avulsa
            </Botao>
          </div>
        )}
      </div>

      {!disponivel ? (
        <div className="p-4">
          <Aviso tipo="info" titulo="Contas a pagar ainda não ativadas">
            Rode a atualização do banco{" "}
            <code>20261206000010_p2_operacao.sql</code> no Supabase para lançar
            as contas do mês, marcar o que foi pago e ver o que está atrasado.
          </Aviso>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 border-b border-linha p-4 text-sm sm:grid-cols-4">
            <Numero
              rotulo="Total do mês"
              valor={formatarMoeda(r.totalCentavos)}
            />
            <Numero rotulo="Já pago" valor={formatarMoeda(r.pagoCentavos)} />
            <Numero
              rotulo="Falta pagar"
              valor={formatarMoeda(r.aPagarCentavos)}
              forte
            />
            <Numero
              rotulo={r.atrasadas ? `${r.atrasadas} atrasada(s)` : "Atrasadas"}
              valor={formatarMoeda(r.atrasadoCentavos)}
              alerta={r.atrasadas > 0}
            />
          </div>
          {lista.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">
              {despesasAtivas > 0
                ? "Nenhuma conta lançada neste mês. Toque em “Lançar despesas do mês” para trazer aluguel, salários e as outras despesas, cada uma com seu vencimento."
                : "Cadastre as despesas da loja abaixo para lançar as contas de cada mês."}
            </p>
          ) : (
            <ul className="divide-y divide-linha">
              {lista.map((c) => {
                const s = situacaoConta(c, hoje);
                return (
                  <li
                    key={c.id}
                    className={`px-4 py-3 sm:flex sm:items-center sm:gap-3 ${s === "paga" ? "opacity-70" : ""}`}
                  >
                    <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{c.descricao}</p>
                        <p className="text-xs text-texto-suave">
                          {s === "paga"
                            ? `Paga em ${formatarData(`${c.pago_em}T12:00:00`)}`
                            : `Vence ${formatarData(`${c.vencimento}T12:00:00`)}`}
                          {!c.despesa_id && " · avulsa"}
                        </p>
                      </div>
                      <span className="numeros shrink-0 font-semibold sm:hidden">
                        {formatarMoeda(c.valor_centavos)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 sm:mt-0">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COR[s]}`}
                      >
                        {ROTULO_SITUACAO[s]}
                      </span>
                      <span className="numeros hidden w-28 text-right font-semibold sm:block">
                        {formatarMoeda(c.valor_centavos)}
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        {s === "paga" ? (
                          <button
                            type="button"
                            disabled={pendente}
                            onClick={() =>
                              executar(() => marcarConta(c.id, false, hoje))
                            }
                            className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme"
                            aria-label={`Desfazer pagamento de ${c.descricao}`}
                          >
                            <Undo2 size={16} aria-hidden />
                          </button>
                        ) : (
                          <Botao
                            tamanho="sm"
                            className="h-11"
                            disabled={pendente}
                            onClick={() =>
                              executar(() => marcarConta(c.id, true, hoje))
                            }
                          >
                            Paguei
                          </Botao>
                        )}
                        <button
                          type="button"
                          onClick={() => setDialogo({ aberto: true, conta: c })}
                          className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme"
                          aria-label={`Editar ${c.descricao}`}
                        >
                          <Pencil size={15} aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={pendente}
                          onClick={() =>
                            window.confirm(
                              `Excluir a conta "${c.descricao}" deste mês?${c.despesa_id ? " Ela volta se você lançar as despesas do mês de novo." : ""}`,
                            ) && executar(() => excluirConta(c.id))
                          }
                          className="flex size-11 items-center justify-center rounded-lg text-texto-suave hover:bg-creme hover:text-status-prejuizo"
                          aria-label={`Excluir ${c.descricao}`}
                        >
                          <Trash2 size={15} aria-hidden />
                        </button>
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
        aberto={dialogo.aberto}
        aoFechar={() => setDialogo({ aberto: false, conta: null })}
        titulo={dialogo.conta ? "Editar conta" : "Conta avulsa"}
        largura="sm:max-w-lg"
      >
        <FormConta
          key={dialogo.conta?.id ?? "nova"}
          conta={dialogo.conta}
          mes={mes}
          categorias={categorias}
          aoTerminar={() => {
            setDialogo({ aberto: false, conta: null });
            router.refresh();
          }}
        />
      </Dialogo>
    </Cartao>
  );
}

function Numero({
  rotulo,
  valor,
  forte,
  alerta,
}: {
  rotulo: string;
  valor: string;
  forte?: boolean;
  alerta?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-texto-suave">{rotulo}</p>
      <p
        className={`numeros font-serif text-xl ${forte ? "font-semibold" : ""} ${alerta ? "text-status-prejuizo" : ""}`}
      >
        {valor}
      </p>
    </div>
  );
}
