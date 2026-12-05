"use client";

import { Mail, MapPin, Pencil, Phone, Plus, Power, Search, Trash2, Truck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { useResultadoAcao } from "@/components/comum/usar-resultado";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { AreaTexto, CaixaMarcacao, Campo, CLASSE_ENTRADA } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { ResultadoAcao } from "@/lib/acoes";
import type { LinhaFornecedor } from "@/lib/dados/mapeadores";
import { alternarFornecedor, excluirFornecedor, salvarFornecedor } from "./acoes";

export type FornecedorComContagem = LinhaFornecedor & { produtos: number };

function FormFornecedor({ fornecedor, aoTerminar }: { fornecedor: LinhaFornecedor | null; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao, FormData>(salvarFornecedor, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  const f = fornecedor;
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {f && <input type="hidden" name="id" value={f.id} />}
      <Campo rotulo="Razão social ou nome" name="nome" defaultValue={f?.nome} obrigatorio erro={erro("nome")} classeEnvoltorio="sm:col-span-2" />
      <Campo rotulo="Nome fantasia" name="nome_fantasia" defaultValue={f?.nome_fantasia ?? ""} erro={erro("nome_fantasia")} />
      <Campo rotulo="CNPJ ou CPF" name="documento" defaultValue={f?.documento ?? ""} erro={erro("documento")} inputMode="numeric" />
      <Campo rotulo="Contato" name="contato" defaultValue={f?.contato ?? ""} erro={erro("contato")} placeholder="Nome da representante" />
      <Campo rotulo="Telefone / WhatsApp" name="telefone" defaultValue={f?.telefone ?? ""} erro={erro("telefone")} type="tel" />
      <Campo rotulo="E-mail" name="email" defaultValue={f?.email ?? ""} erro={erro("email")} type="email" classeEnvoltorio="sm:col-span-2" />
      <Campo rotulo="Cidade" name="cidade" defaultValue={f?.cidade ?? ""} erro={erro("cidade")} />
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="UF" name="uf" defaultValue={f?.uf ?? ""} erro={erro("uf")} maxLength={2} className="uppercase" />
        <Campo rotulo="Prazo (dias)" name="prazo_pagamento_dias" defaultValue={f?.prazo_pagamento_dias ?? ""} erro={erro("prazo_pagamento_dias")} inputMode="numeric" />
      </div>
      <AreaTexto rotulo="Observações" name="observacoes" defaultValue={f?.observacoes ?? ""} classeEnvoltorio="sm:col-span-2" placeholder="Pedido mínimo, condições, coleções…" />
      <div className="sm:col-span-2">
        <CaixaMarcacao rotulo="Ativo" name="ativo" defaultChecked={f?.ativo ?? true} />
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

export function PainelFornecedores({ fornecedores }: { fornecedores: FornecedorComContagem[] }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [dialogo, setDialogo] = useState<{ aberto: boolean; item: LinhaFornecedor | null }>({ aberto: false, item: null });
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("ativos");

  const termo = busca.trim().toLowerCase();
  const filtrados = fornecedores.filter(
    (f) =>
      (termo === "" || [f.nome, f.nome_fantasia, f.contato, f.cidade].some((c) => c?.toLowerCase().includes(termo))) &&
      (situacao === "todos" || (situacao === "ativos" ? f.ativo : !f.ativo)),
  );

  const executar = (fn: () => Promise<ResultadoAcao>) =>
    iniciar(async () => {
      const r = await fn();
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      router.refresh();
    });
  const excluir = (f: FornecedorComContagem) => {
    const aviso = f.produtos > 0 ? ` ${f.produtos} produto(s) ficarão sem fornecedor. Prefira desativar.` : "";
    if (window.confirm(`Excluir "${f.nome}"?${aviso}`)) executar(() => excluirFornecedor(f.id));
  };
  const abrir = (item: LinhaFornecedor | null) => setDialogo({ aberto: true, item });
  const fechar = () => {
    setDialogo({ aberto: false, item: null });
    router.refresh();
  };

  const botoes = (f: FornecedorComContagem) => (
    <div className="flex justify-end gap-1">
      <button type="button" className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Editar ${f.nome}`} onClick={() => abrir(f)}>
        <Pencil size={15} aria-hidden />
      </button>
      <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={f.ativo ? `Desativar ${f.nome}` : `Reativar ${f.nome}`} onClick={() => executar(() => alternarFornecedor(f.id, !f.ativo))}>
        <Power size={15} aria-hidden />
      </button>
      <button type="button" disabled={pendente} className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-status-prejuizo" aria-label={`Excluir ${f.nome}`} onClick={() => excluir(f)}>
        <Trash2 size={15} aria-hidden />
      </button>
    </div>
  );

  return (
    <>
      <Cartao>
        <div className="flex flex-wrap items-center gap-2 border-b border-linha p-4">
          <div className="relative min-w-48 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
            <input className={`${CLASSE_ENTRADA} pl-9`} placeholder="Buscar por nome, contato ou cidade…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar fornecedor" />
          </div>
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Filtrar por situação">
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
            <option value="todos">Todos</option>
          </select>
          <Botao onClick={() => abrir(null)}>
            <Plus size={16} aria-hidden /> Novo fornecedor
          </Botao>
        </div>

        {fornecedores.length === 0 ? (
          <div className="p-4">
            <EstadoVazio icone={Truck} titulo="Nenhum fornecedor cadastrado" texto="Cadastre as marcas e confecções de quem você compra para filtrar produtos e acompanhar margens por fornecedor." />
          </div>
        ) : filtrados.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Nenhum fornecedor com esses filtros.</p>
        ) : (
          <>
            <div className="hidden md:block">
              <Tabela>
                <thead>
                  <tr>
                    <Th>Fornecedor</Th>
                    <Th>Contato</Th>
                    <Th>Cidade</Th>
                    <Th alinhar="direita">Prazo</Th>
                    <Th alinhar="direita">Produtos</Th>
                    <Th alinhar="direita">
                      <span className="sr-only">Ações</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((f) => (
                    <tr key={f.id} className={f.ativo ? "" : "opacity-60"}>
                      <Td>
                        <span className="font-semibold">{f.nome_fantasia || f.nome}</span>
                        {f.nome_fantasia && <span className="block text-xs text-texto-suave">{f.nome}</span>}
                        {!f.ativo && <Etiqueta>Inativo</Etiqueta>}
                      </Td>
                      <Td>
                        {f.contato && <span className="block">{f.contato}</span>}
                        <span className="text-xs text-texto-suave">{[f.telefone, f.email].filter(Boolean).join(" · ") || "—"}</span>
                      </Td>
                      <Td>{f.cidade ? `${f.cidade}${f.uf ? `/${f.uf}` : ""}` : "—"}</Td>
                      <Td alinhar="direita" className="numeros">{f.prazo_pagamento_dias != null ? `${f.prazo_pagamento_dias} dias` : "—"}</Td>
                      <Td alinhar="direita" className="numeros">{f.produtos}</Td>
                      <Td alinhar="direita">{botoes(f)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Tabela>
            </div>
            <ul className="divide-y divide-linha md:hidden">
              {filtrados.map((f) => (
                <li key={f.id} className={`flex gap-3 p-4 ${f.ativo ? "" : "opacity-60"}`}>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold">
                      {f.nome_fantasia || f.nome} {!f.ativo && <Etiqueta>Inativo</Etiqueta>}
                    </p>
                    {f.telefone && (
                      <a href={`tel:${f.telefone}`} className="flex items-center gap-1.5 text-sm text-texto-suave">
                        <Phone size={13} aria-hidden /> {f.telefone}
                      </a>
                    )}
                    {f.email && (
                      <a href={`mailto:${f.email}`} className="flex items-center gap-1.5 truncate text-sm text-texto-suave">
                        <Mail size={13} aria-hidden /> {f.email}
                      </a>
                    )}
                    {f.cidade && (
                      <p className="flex items-center gap-1.5 text-sm text-texto-suave">
                        <MapPin size={13} aria-hidden /> {f.cidade}
                        {f.uf ? `/${f.uf}` : ""}
                      </p>
                    )}
                    <p className="text-xs text-texto-suave">{f.produtos} produto(s)</p>
                  </div>
                  {botoes(f)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Cartao>
      <Dialogo aberto={dialogo.aberto} aoFechar={() => setDialogo({ aberto: false, item: null })} titulo={dialogo.item ? "Editar fornecedor" : "Novo fornecedor"} largura="sm:max-w-2xl">
        <FormFornecedor key={dialogo.item?.id ?? "novo"} fornecedor={dialogo.item} aoTerminar={fechar} />
      </Dialogo>
    </>
  );
}
