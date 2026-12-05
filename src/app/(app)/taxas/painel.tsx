"use client";

import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { notificarSucesso, useResultadoAcao } from "@/components/comum/usar-resultado";
import { Botao } from "@/components/ui/botao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CaixaMarcacao, Campo, CampoMoeda, CampoPercentual, centavosParaTexto, decimalParaTextoPercentual } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { ResultadoAcao } from "@/lib/acoes";
import { formatarMoeda, formatarPercentual } from "@/lib/formatos";
import type { LinhaCanal, LinhaFormaPagamento } from "@/lib/dados/mapeadores";
import { excluirTaxa, salvarCanal, salvarFormaPagamento } from "./acoes";

type Impacto = { eventoId: string; afetados: number } | null;

function Rodape({ salvando, aoCancelar, estado }: { salvando: boolean; aoCancelar: () => void; estado: ResultadoAcao<Impacto> }) {
  return (
    <>
      {!estado.ok && !estado.campos && <p className="text-sm text-erro sm:col-span-2">{estado.erro}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Botao variante="secundario" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" carregando={salvando}>
          Salvar
        </Botao>
      </div>
    </>
  );
}

function FormForma({ forma, aoTerminar }: { forma: LinhaFormaPagamento | null; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao<Impacto>, FormData>(salvarFormaPagamento, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {forma && <input type="hidden" name="id" value={forma.id} />}
      <Campo rotulo="Nome" name="nome" defaultValue={forma?.nome} obrigatorio erro={erro("nome")} placeholder="Ex.: Crédito 3x" classeEnvoltorio="sm:col-span-2" />
      <CampoPercentual rotulo="Taxa sobre a venda" name="taxa_percentual" valorInicial={decimalParaTextoPercentual(forma ? Number(forma.taxa_percentual) : null)} obrigatorio erro={erro("taxa_percentual")} ajuda="Use 0 se não houver (ex.: PIX, dinheiro)." />
      <CampoMoeda rotulo="Taxa fixa por venda" name="taxa_fixa_centavos" valorInicial={centavosParaTexto(forma ? Number(forma.taxa_fixa_centavos) : null)} erro={erro("taxa_fixa_centavos")} ajuda="Valor cobrado por transação. Entra no custo de cada peça." />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <CaixaMarcacao rotulo="Usar no preço sugerido" name="padrao_precificacao" defaultChecked={forma?.padrao_precificacao ?? false} ajuda="As taxas desta forma entram no preço sugerido de todas as peças. Só uma pode ser a padrão." />
        <CaixaMarcacao rotulo="Ativa" name="ativa" defaultChecked={forma?.ativa ?? true} />
      </div>
      <Rodape salvando={salvando} aoCancelar={aoTerminar} estado={estado} />
    </form>
  );
}

function FormCanal({ canal, aoTerminar }: { canal: LinhaCanal | null; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao<Impacto>, FormData>(salvarCanal, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {canal && <input type="hidden" name="id" value={canal.id} />}
      <Campo rotulo="Nome" name="nome" defaultValue={canal?.nome} obrigatorio erro={erro("nome")} placeholder="Ex.: Instagram" classeEnvoltorio="sm:col-span-2" />
      <CampoPercentual rotulo="Taxa do canal" name="taxa_percentual" valorInicial={decimalParaTextoPercentual(canal ? Number(canal.taxa_percentual) : null)} obrigatorio erro={erro("taxa_percentual")} ajuda="Ex.: tarifa do marketplace. Use 0 se não houver." />
      <CampoPercentual rotulo="Comissão de venda" name="comissao_percentual" valorInicial={decimalParaTextoPercentual(canal ? Number(canal.comissao_percentual) : null)} obrigatorio erro={erro("comissao_percentual")} ajuda="Comissão de vendedora ou afiliada. Use 0 se não houver." />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <CaixaMarcacao rotulo="Usar no preço sugerido" name="padrao_precificacao" defaultChecked={canal?.padrao_precificacao ?? false} ajuda="A taxa e a comissão deste canal entram no preço sugerido. Só um pode ser o padrão." />
        <CaixaMarcacao rotulo="Ativo" name="ativo" defaultChecked={canal?.ativo ?? true} />
      </div>
      <Rodape salvando={salvando} aoCancelar={aoTerminar} estado={estado} />
    </form>
  );
}

function Acoes({ nome, aoEditar, aoExcluir, pendente }: { nome: string; aoEditar: () => void; aoExcluir: () => void; pendente: boolean }) {
  return (
    <div className="flex justify-end gap-1">
      <button type="button" className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Editar ${nome}`} onClick={aoEditar}>
        <Pencil size={15} aria-hidden />
      </button>
      <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-status-prejuizo" aria-label={`Excluir ${nome}`} onClick={aoExcluir}>
        <Trash2 size={15} aria-hidden />
      </button>
    </div>
  );
}

const Padrao = () => (
  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-caramelo/20 px-2 py-0.5 text-[0.65rem] font-semibold text-marrom">
    <Star size={10} aria-hidden /> No preço sugerido
  </span>
);

export function PainelTaxas({ formas, canais }: { formas: LinhaFormaPagamento[]; canais: LinhaCanal[] }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [formaAberta, setFormaAberta] = useState<{ aberto: boolean; item: LinhaFormaPagamento | null }>({ aberto: false, item: null });
  const [canalAberto, setCanalAberto] = useState<{ aberto: boolean; item: LinhaCanal | null }>({ aberto: false, item: null });

  const excluir = (tabela: "formas_pagamento" | "canais_venda", id: string, nome: string) => {
    if (!window.confirm(`Excluir "${nome}"? Se já foi usado em vendas, desative em vez de excluir.`)) return;
    iniciar(async () => {
      const r = await excluirTaxa(tabela, id);
      if (!r.ok) notificar({ tipo: "erro", texto: r.erro });
      else notificarSucesso(notificar, r.mensagem ?? "Excluído.", r.dados);
      router.refresh();
    });
  };
  const fecharForma = () => {
    setFormaAberta({ aberto: false, item: null });
    router.refresh();
  };
  const fecharCanal = () => {
    setCanalAberto({ aberto: false, item: null });
    router.refresh();
  };

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Cartao>
        <CabecalhoCartao
          titulo="Formas de pagamento"
          descricao="PIX, débito, crédito à vista e parcelado."
          acoes={
            <Botao tamanho="sm" onClick={() => setFormaAberta({ aberto: true, item: null })}>
              <Plus size={14} aria-hidden /> Nova
            </Botao>
          }
        />
        {formas.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Cadastre as formas de pagamento que a loja aceita e marque a mais usada como padrão do preço sugerido.</p>
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Forma</Th>
                <Th alinhar="direita">Taxa</Th>
                <Th alinhar="direita">Fixa</Th>
                <Th alinhar="direita">
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {formas.map((f) => (
                <tr key={f.id} className={f.ativa ? "" : "opacity-60"}>
                  <Td>
                    <span className="font-semibold">{f.nome}</span>
                    {f.padrao_precificacao && f.ativa && <Padrao />}
                    {!f.ativa && <span className="ml-2"><Etiqueta>Inativa</Etiqueta></span>}
                  </Td>
                  <Td alinhar="direita" className="numeros">{formatarPercentual(Number(f.taxa_percentual))}</Td>
                  <Td alinhar="direita" className="numeros">{Number(f.taxa_fixa_centavos) > 0 ? formatarMoeda(Number(f.taxa_fixa_centavos)) : "—"}</Td>
                  <Td alinhar="direita">
                    <Acoes nome={f.nome} pendente={pendente} aoEditar={() => setFormaAberta({ aberto: true, item: f })} aoExcluir={() => excluir("formas_pagamento", f.id, f.nome)} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
      </Cartao>

      <Cartao>
        <CabecalhoCartao
          titulo="Canais de venda"
          descricao="Loja física, WhatsApp, Instagram, marketplace."
          acoes={
            <Botao tamanho="sm" onClick={() => setCanalAberto({ aberto: true, item: null })}>
              <Plus size={14} aria-hidden /> Novo
            </Botao>
          }
        />
        {canais.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Cadastre os canais por onde você vende. Canais sem taxa (loja, WhatsApp) também valem para os relatórios.</p>
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Canal</Th>
                <Th alinhar="direita">Taxa</Th>
                <Th alinhar="direita">Comissão</Th>
                <Th alinhar="direita">
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {canais.map((c) => (
                <tr key={c.id} className={c.ativo ? "" : "opacity-60"}>
                  <Td>
                    <span className="font-semibold">{c.nome}</span>
                    {c.padrao_precificacao && c.ativo && <Padrao />}
                    {!c.ativo && <span className="ml-2"><Etiqueta>Inativo</Etiqueta></span>}
                  </Td>
                  <Td alinhar="direita" className="numeros">{formatarPercentual(Number(c.taxa_percentual))}</Td>
                  <Td alinhar="direita" className="numeros">{formatarPercentual(Number(c.comissao_percentual))}</Td>
                  <Td alinhar="direita">
                    <Acoes nome={c.nome} pendente={pendente} aoEditar={() => setCanalAberto({ aberto: true, item: c })} aoExcluir={() => excluir("canais_venda", c.id, c.nome)} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
      </Cartao>

      <Dialogo aberto={formaAberta.aberto} aoFechar={() => setFormaAberta({ aberto: false, item: null })} titulo={formaAberta.item ? "Editar forma de pagamento" : "Nova forma de pagamento"}>
        <FormForma key={formaAberta.item?.id ?? "nova"} forma={formaAberta.item} aoTerminar={fecharForma} />
      </Dialogo>
      <Dialogo aberto={canalAberto.aberto} aoFechar={() => setCanalAberto({ aberto: false, item: null })} titulo={canalAberto.item ? "Editar canal" : "Novo canal"}>
        <FormCanal key={canalAberto.item?.id ?? "novo"} canal={canalAberto.item} aoTerminar={fecharCanal} />
      </Dialogo>
    </div>
  );
}
