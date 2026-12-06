"use client";

import { AtSign, Cake, MessageCircle, Pencil, Plus, Power, Search, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { AreaTexto, CaixaMarcacao, Campo, CLASSE_ENTRADA } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { ResultadoAcao } from "@/lib/acoes";
import { formatarData, formatarMoeda } from "@/lib/formatos";
import type { ResumoCliente } from "@/lib/pdv/pedidos";
import type { Tables } from "@/lib/supabase/database.types";
import { combinaBusca } from "@/lib/texto";
import { formatarTelefone, linkWhatsApp } from "@/lib/whatsapp";
import Link from "next/link";
import { alternarCliente, excluirCliente, salvarCliente } from "./acoes";

type LinhaCliente = Tables<"clientes">;
export type ClienteDaLista = LinhaCliente & { resumo: ResumoCliente | null };


function aniversarioNoMes(data: string | null, mes: number) {
  return !!data && Number(data.slice(5, 7)) === mes + 1;
}

type EstadoSalvar = ResultadoAcao<{ id: string; nome: string }>;

/** Formulário de cliente; também usado no cadastro rápido do PDV. */
export function FormCliente({ cliente, aoTerminar, aoSalvar }: { cliente: LinhaCliente | null; aoTerminar: () => void; aoSalvar?: (c: { id: string; nome: string }) => void }) {
  const [estado, acao, salvando] = useActionState<EstadoSalvar, FormData>(salvarCliente, { ok: true });
  const notificar = useNotificar();
  const anterior = useRef(estado);
  useEffect(() => {
    if (estado === anterior.current) return;
    anterior.current = estado;
    if (!estado.ok) {
      if (!estado.campos) notificar({ tipo: "erro", texto: estado.erro });
      return;
    }
    notificar({ tipo: "sucesso", texto: estado.mensagem ?? "Cliente salva." });
    if (estado.dados) aoSalvar?.(estado.dados);
    aoTerminar();
  }, [estado, notificar, aoSalvar, aoTerminar]);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  const c = cliente;
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {c && <input type="hidden" name="id" value={c.id} />}
      <Campo rotulo="Nome" name="nome" defaultValue={c?.nome} obrigatorio erro={erro("nome")} classeEnvoltorio="sm:col-span-2" autoFocus />
      <Campo rotulo="Telefone / WhatsApp" name="telefone" defaultValue={c?.telefone ?? ""} erro={erro("telefone")} type="tel" placeholder="(31) 99999-0000" />
      <Campo rotulo="Instagram" name="instagram" defaultValue={c?.instagram ?? ""} erro={erro("instagram")} placeholder="@cliente" />
      <Campo rotulo="E-mail" name="email" defaultValue={c?.email ?? ""} erro={erro("email")} type="email" />
      <Campo rotulo="Aniversário" name="data_nascimento" defaultValue={c?.data_nascimento ?? ""} erro={erro("data_nascimento")} type="date" />
      <Campo rotulo="CPF" name="documento" defaultValue={c?.documento ?? ""} erro={erro("documento")} inputMode="numeric" />
      <Campo rotulo="Endereço" name="endereco" defaultValue={c?.endereco ?? ""} erro={erro("endereco")} />
      <Campo rotulo="Cidade" name="cidade" defaultValue={c?.cidade ?? ""} erro={erro("cidade")} />
      <Campo rotulo="UF" name="uf" defaultValue={c?.uf ?? ""} erro={erro("uf")} maxLength={2} className="uppercase" />
      <Campo rotulo="Tamanhos que usa" name="tamanhos" defaultValue={c?.tamanhos ?? ""} erro={erro("tamanhos")} placeholder="Ex.: M, calça 40" />
      <Campo rotulo="Gosta de" name="preferencias" defaultValue={c?.preferencias ?? ""} erro={erro("preferencias")} placeholder="Ex.: vestidos midi, tons terrosos" />
      <AreaTexto rotulo="Observações" name="observacoes" defaultValue={c?.observacoes ?? ""} classeEnvoltorio="sm:col-span-2" placeholder="Peças que pediu, ajustes, como prefere ser atendida…" />
      <div className="space-y-2 sm:col-span-2">
        <CaixaMarcacao rotulo="Aceita receber novidades pelo WhatsApp" name="aceita_mensagens" defaultChecked={c?.aceita_mensagens ?? true} ajuda="Desmarque se ela pediu para não receber mensagens de promoção." />
        <CaixaMarcacao rotulo="Ativa" name="ativo" defaultChecked={c?.ativo ?? true} />
      </div>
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

export function PainelClientes({ clientes, abrirNova = false }: { clientes: ClienteDaLista[]; abrirNova?: boolean }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [dialogo, setDialogo] = useState<{ aberto: boolean; item: LinhaCliente | null }>({ aberto: abrirNova, item: null });
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("ativos");
  const [ordem, setOrdem] = useState<"nome" | "total" | "recente">("nome");
  const [mes] = useState(() => new Date().getMonth());

  const filtrados = clientes
    .filter(
      (c) =>
        combinaBusca(busca, [c.nome, c.telefone, c.telefone?.replace(/\D/g, ""), c.instagram, c.email, c.cidade, c.tamanhos]) &&
        (situacao === "todos" || (situacao === "aniversario" ? aniversarioNoMes(c.data_nascimento, mes) && c.ativo : situacao === "ativos" ? c.ativo : !c.ativo)),
    )
    .sort((a, b) =>
      ordem === "total"
        ? (b.resumo?.totalCentavos ?? 0) - (a.resumo?.totalCentavos ?? 0)
        : ordem === "recente"
          ? (b.resumo?.ultimaCompra ?? "").localeCompare(a.resumo?.ultimaCompra ?? "")
          : a.nome.localeCompare(b.nome, "pt-BR"),
    );
  const aniversariantes = clientes.filter((c) => c.ativo && aniversarioNoMes(c.data_nascimento, mes)).length;

  const executar = (fn: () => Promise<ResultadoAcao>) =>
    iniciar(async () => {
      const r = await fn();
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      router.refresh();
    });
  const excluir = (c: ClienteDaLista) => {
    const aviso = c.resumo ? ` Os ${c.resumo.pedidos} pedido(s) dela continuam no histórico, sem cliente. Prefira desativar.` : "";
    if (window.confirm(`Excluir "${c.nome}"?${aviso}`)) executar(() => excluirCliente(c.id));
  };
  const abrir = (item: LinhaCliente | null) => setDialogo({ aberto: true, item });
  const fechar = () => {
    setDialogo({ aberto: false, item: null });
    router.refresh();
  };

  const contatos = (c: ClienteDaLista) => {
    const wa = linkWhatsApp(c.telefone);
    return (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-suave">
        {wa ? (
          <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-texto">
            <MessageCircle size={13} aria-hidden /> {formatarTelefone(c.telefone)}
          </a>
        ) : (
          c.telefone
        )}
        {c.tamanhos && <span>Veste {c.tamanhos}</span>}
        {c.instagram && (
          <a href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-texto">
            <AtSign size={13} aria-hidden /> @{c.instagram}
          </a>
        )}
      </span>
    );
  };
  const botoes = (c: ClienteDaLista) => (
    <div className="flex justify-end gap-1">
      <button type="button" className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Editar ${c.nome}`} onClick={() => abrir(c)}>
        <Pencil size={15} aria-hidden />
      </button>
      <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={c.ativo ? `Desativar ${c.nome}` : `Reativar ${c.nome}`} onClick={() => executar(() => alternarCliente(c.id, !c.ativo))}>
        <Power size={15} aria-hidden />
      </button>
      <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-status-prejuizo" aria-label={`Excluir ${c.nome}`} onClick={() => excluir(c)}>
        <Trash2 size={15} aria-hidden />
      </button>
    </div>
  );
  const nome = (c: ClienteDaLista) => (
    <span className="font-semibold">
      <Link href={`/clientes/${c.id}`} className="underline-offset-2 hover:underline">
        {c.nome}
      </Link>{" "}
      {aniversarioNoMes(c.data_nascimento, mes) && (
        <span title={`Aniversário em ${formatarData(`${c.data_nascimento}T12:00:00`).slice(0, 5)}`} className="inline-flex align-middle text-caramelo">
          <Cake size={14} aria-label="Aniversário neste mês" />
        </span>
      )}{" "}
      {!c.ativo && <Etiqueta>Inativa</Etiqueta>}
    </span>
  );

  return (
    <>
      <Cartao>
        <div className="flex flex-wrap items-center gap-2 border-b border-linha p-4">
          <div className="relative min-w-48 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
            <input className={`${CLASSE_ENTRADA} pl-9`} placeholder="Buscar por nome, telefone, Instagram…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar cliente" />
          </div>
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Filtrar clientes">
            <option value="ativos">Ativas</option>
            <option value="aniversario">Aniversariantes do mês ({aniversariantes})</option>
            <option value="inativos">Inativas</option>
            <option value="todos">Todas</option>
          </select>
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)} aria-label="Ordenar clientes">
            <option value="nome">Nome</option>
            <option value="total">Quem mais comprou</option>
            <option value="recente">Compra mais recente</option>
          </select>
          <Botao onClick={() => abrir(null)}>
            <Plus size={16} aria-hidden /> Nova cliente
          </Botao>
        </div>

        {clientes.length === 0 ? (
          <div className="p-4">
            <EstadoVazio icone={Users} titulo="Nenhuma cliente cadastrada" texto="Cadastre aqui ou direto no PDV, na hora da venda. O histórico de compras de cada uma aparece automaticamente." />
          </div>
        ) : filtrados.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Nenhuma cliente com esses filtros.</p>
        ) : (
          <>
            <div className="hidden md:block">
              <Tabela>
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>Cidade</Th>
                    <Th alinhar="direita">Pedidos</Th>
                    <Th alinhar="direita">Total comprado</Th>
                    <Th alinhar="direita">Ticket médio</Th>
                    <Th alinhar="direita">Última compra</Th>
                    <Th alinhar="direita">
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((c) => (
                    <tr key={c.id} className={c.ativo ? "" : "opacity-60"}>
                      <Td>
                        {nome(c)}
                        {contatos(c)}
                      </Td>
                      <Td>{c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ""}` : "—"}</Td>
                      <Td alinhar="direita" className="numeros">
                        {c.resumo?.pedidos ?? 0}
                      </Td>
                      <Td alinhar="direita" className="numeros font-semibold">
                        {formatarMoeda(c.resumo?.totalCentavos ?? 0)}
                      </Td>
                      <Td alinhar="direita" className="numeros">
                        {formatarMoeda(c.resumo?.ticketMedioCentavos)}
                      </Td>
                      <Td alinhar="direita" className="numeros">
                        {formatarData(c.resumo?.ultimaCompra)}
                      </Td>
                      <Td alinhar="direita">{botoes(c)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </div>
            <ul className="divide-y divide-linha md:hidden">
              {filtrados.map((c) => (
                <li key={c.id} className={`flex gap-3 p-4 ${c.ativo ? "" : "opacity-60"}`}>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p>{nome(c)}</p>
                    {contatos(c)}
                    <p className="text-xs text-texto-suave">
                      {c.resumo ? (
                        <>
                          {c.resumo.pedidos} pedido(s) · <span className="numeros font-semibold text-texto">{formatarMoeda(c.resumo.totalCentavos)}</span> · última em {formatarData(c.resumo.ultimaCompra)}
                        </>
                      ) : (
                        "Sem compras registradas"
                      )}
                    </p>
                  </div>
                  {botoes(c)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Cartao>
      <Dialogo aberto={dialogo.aberto} aoFechar={() => setDialogo({ aberto: false, item: null })} titulo={dialogo.item ? "Editar cliente" : "Nova cliente"} largura="sm:max-w-2xl">
        <FormCliente key={dialogo.item?.id ?? "nova"} cliente={dialogo.item} aoTerminar={fechar} />
      </Dialogo>
    </>
  );
}
