"use client";

import { Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState, useTransition } from "react";
import { notificarSucesso, useResultadoAcao } from "@/components/comum/usar-resultado";
import { Botao } from "@/components/ui/botao";
import { Cartao } from "@/components/ui/cartao";
import { AreaTexto, CaixaMarcacao, Campo, CampoMoeda, CLASSE_ENTRADA, Selecao, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { useNotificar } from "@/components/ui/notificacoes";
import { Etiqueta } from "@/components/ui/selo";
import { Tabela, Td, Th } from "@/components/ui/tabela";
import type { ResultadoAcao } from "@/lib/acoes";
import { arredondarCentavos } from "@/lib/financeiro/decimal";
import { converterParaMensal, type Periodicidade } from "@/lib/financeiro/periodicidade";
import { formatarMoeda } from "@/lib/formatos";
import type { LinhaCategoria, LinhaDespesa } from "@/lib/dados/mapeadores";
import { PERIODICIDADES } from "@/lib/validacao/cadastros";
import { Receipt } from "lucide-react";
import { alternarDespesa, excluirDespesa, salvarDespesa } from "./acoes";

type Impacto = { eventoId: string; afetados: number } | null;
const rotuloPeriodo = (p: string) => PERIODICIDADES.find((x) => x.valor === p)?.rotulo ?? p;

function mensal(d: LinhaDespesa): number | null {
  const m = converterParaMensal(Number(d.valor_centavos), d.periodicidade as Periodicidade);
  return m === null ? null : arredondarCentavos(m);
}

function FormDespesa({ despesa, categorias, aoTerminar }: { despesa: LinhaDespesa | null; categorias: LinhaCategoria[]; aoTerminar: () => void }) {
  const [estado, acao, salvando] = useActionState<ResultadoAcao<Impacto>, FormData>(salvarDespesa, { ok: true });
  useResultadoAcao(estado, aoTerminar);
  const erro = (c: string) => (!estado.ok ? estado.campos?.[c] : undefined);
  return (
    <form action={acao} className="grid gap-4 sm:grid-cols-2" noValidate>
      {despesa && <input type="hidden" name="id" value={despesa.id} />}
      <Campo rotulo="Descrição" name="descricao" defaultValue={despesa?.descricao} obrigatorio erro={erro("descricao")} classeEnvoltorio="sm:col-span-2" placeholder="Ex.: Aluguel da loja" />
      <CampoMoeda rotulo="Valor" name="valor_centavos" valorInicial={centavosParaTexto(despesa ? Number(despesa.valor_centavos) : null)} obrigatorio erro={erro("valor_centavos")} />
      <Selecao rotulo="Periodicidade" name="periodicidade" defaultValue={despesa?.periodicidade ?? "mensal"} erro={erro("periodicidade")}>
        {PERIODICIDADES.map((p) => (
          <option key={p.valor} value={p.valor}>
            {p.rotulo}
          </option>
        ))}
      </Selecao>
      <Selecao rotulo="Categoria" name="categoria_id" defaultValue={despesa?.categoria_id ?? ""} erro={erro("categoria_id")} ajuda={categorias.length === 0 ? "Crie categorias em Configurações." : undefined}>
        <option value="">Sem categoria</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </Selecao>
      <Campo rotulo="Começa em" name="data_referencia" type="date" defaultValue={despesa?.data_referencia ?? ""} erro={erro("data_referencia")} ajuda="Antes dessa data a despesa não entra no mês. Despesa única: o dia dela." />
      <Campo rotulo="Vence todo dia" name="dia_vencimento" inputMode="numeric" placeholder="Ex.: 10" defaultValue={despesa?.dia_vencimento ?? ""} erro={erro("dia_vencimento")} ajuda="Usado nas contas a pagar. Vazio: o mesmo dia da data de início." />
      <Selecao rotulo="Tipo" name="tipo" defaultValue={despesa?.tipo ?? "fixa"} ajuda="Só despesas fixas entram no rateio do preço.">
        <option value="fixa">Fixa</option>
        <option value="variavel">Variável</option>
      </Selecao>
      <AreaTexto rotulo="Observações" name="observacoes" defaultValue={despesa?.observacoes ?? ""} classeEnvoltorio="sm:col-span-2" />
      <div className="sm:col-span-2">
        <CaixaMarcacao rotulo="Ativa" name="ativa" defaultChecked={despesa?.ativa ?? true} ajuda="Despesas inativas ficam fora do cálculo, mas continuam no histórico." />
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

export function PainelDespesas({ despesas, categorias, abrirNova = false }: { despesas: LinhaDespesa[]; categorias: LinhaCategoria[]; abrirNova?: boolean }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [dialogo, setDialogo] = useState<{ aberto: boolean; despesa: LinhaDespesa | null }>({ aberto: abrirNova, despesa: null });
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [situacao, setSituacao] = useState("ativas");

  const catPorId = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias]);
  const filtradas = despesas.filter(
    (d) =>
      (busca === "" || d.descricao.toLowerCase().includes(busca.toLowerCase())) &&
      (categoria === "" || d.categoria_id === categoria) &&
      (situacao === "todas" || (situacao === "ativas" ? d.ativa : !d.ativa)),
  );

  const executar = (fn: () => Promise<ResultadoAcao<Impacto>>) =>
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) notificar({ tipo: "erro", texto: r.erro });
      else notificarSucesso(notificar, r.mensagem ?? "Pronto.", r.dados);
      router.refresh();
    });

  const abrir = (despesa: LinhaDespesa | null) => setDialogo({ aberto: true, despesa });
  const fechar = () => {
    setDialogo({ aberto: false, despesa: null });
    router.refresh();
  };

  return (
    <>
      <Cartao>
        <div className="flex flex-wrap items-center gap-2 border-b border-linha p-4">
          <div className="relative min-w-48 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" aria-hidden />
            <input className={`${CLASSE_ENTRADA} pl-9`} placeholder="Buscar despesa…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar despesa" />
          </div>
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Filtrar por categoria">
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Filtrar por situação">
            <option value="ativas">Ativas</option>
            <option value="inativas">Inativas</option>
            <option value="todas">Todas</option>
          </select>
          <Botao onClick={() => abrir(null)}>
            <Plus size={16} aria-hidden /> Nova despesa
          </Botao>
        </div>

        {despesas.length === 0 ? (
          <div className="p-4">
            <EstadoVazio icone={Receipt} titulo="Nenhuma despesa cadastrada" texto="Cadastre aluguel, salários, sistemas e outras despesas fixas para calcular o rateio no preço das peças." />
          </div>
        ) : filtradas.length === 0 ? (
          <p className="p-6 text-center text-sm text-texto-suave">Nenhuma despesa com esses filtros.</p>
        ) : (
          <>
            {/* Computador: tabela */}
            <div className="hidden md:block">
              <Tabela>
                <thead>
                  <tr>
                    <Th>Despesa</Th>
                    <Th>Categoria</Th>
                    <Th>Periodicidade</Th>
                    <Th alinhar="direita">Valor</Th>
                    <Th alinhar="direita">Por mês</Th>
                    <Th>Situação</Th>
                    <Th alinhar="direita">Ações</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.map((d) => {
                    const cat = d.categoria_id ? catPorId.get(d.categoria_id) : null;
                    const m = mensal(d);
                    return (
                      <tr key={d.id} className={d.ativa ? "" : "opacity-60"}>
                        <Td>
                          <p className="font-semibold">{d.descricao}</p>
                          {d.observacoes && <p className="text-xs text-texto-suave">{d.observacoes}</p>}
                        </Td>
                        <Td>
                          {cat ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="size-2.5 rounded-full" style={{ background: cat.cor ?? "#C9A27E" }} aria-hidden />
                              {cat.nome}
                            </span>
                          ) : (
                            <span className="text-texto-suave">—</span>
                          )}
                        </Td>
                        <Td>
                          {rotuloPeriodo(d.periodicidade)}
                          {d.tipo === "variavel" && <span className="ml-1 text-xs text-texto-suave">(variável)</span>}
                        </Td>
                        <Td alinhar="direita" className="numeros">
                          {formatarMoeda(Number(d.valor_centavos))}
                        </Td>
                        <Td alinhar="direita" className="numeros font-semibold">
                          {m === null ? <span className="text-xs font-normal text-texto-suave">fora do rateio</span> : formatarMoeda(m)}
                        </Td>
                        <Td>{d.ativa ? <Etiqueta tom="ok">Ativa</Etiqueta> : <Etiqueta>Inativa</Etiqueta>}</Td>
                        <Td alinhar="direita">
                          <div className="flex justify-end gap-1">
                            <button type="button" className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto" aria-label={`Editar ${d.descricao}`} onClick={() => abrir(d)}>
                              <Pencil size={15} aria-hidden />
                            </button>
                            <button
                              type="button"
                              disabled={pendente}
                              className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-texto"
                              aria-label={d.ativa ? `Desativar ${d.descricao}` : `Reativar ${d.descricao}`}
                              title={d.ativa ? "Desativar" : "Reativar"}
                              onClick={() => executar(() => alternarDespesa(d.id, !d.ativa))}
                            >
                              <Power size={15} aria-hidden />
                            </button>
                            <button
                              type="button"
                              disabled={pendente}
                              className="rounded p-1.5 text-texto-suave hover:bg-creme hover:text-status-prejuizo"
                              aria-label={`Excluir ${d.descricao}`}
                              onClick={() => {
                                if (window.confirm(`Excluir "${d.descricao}"? Para só tirar do cálculo, prefira desativar.`)) executar(() => excluirDespesa(d.id));
                              }}
                            >
                              <Trash2 size={15} aria-hidden />
                            </button>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Tabela>
            </div>

            {/* Celular: cartões */}
            <ul className="divide-y divide-linha md:hidden">
              {filtradas.map((d) => {
                const m = mensal(d);
                return (
                  <li key={d.id} className={`flex items-center gap-3 p-4 ${d.ativa ? "" : "opacity-60"}`}>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => abrir(d)}>
                      <p className="truncate font-semibold">{d.descricao}</p>
                      <p className="text-xs text-texto-suave">
                        {formatarMoeda(Number(d.valor_centavos))} · {rotuloPeriodo(d.periodicidade)}
                        {!d.ativa && " · Inativa"}
                      </p>
                    </button>
                    <div className="numeros text-right text-sm font-semibold">{m === null ? "—" : formatarMoeda(m)}<span className="block text-[0.65rem] font-normal text-texto-suave">por mês</span></div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Cartao>

      <Dialogo aberto={dialogo.aberto} aoFechar={() => setDialogo({ aberto: false, despesa: null })} titulo={dialogo.despesa ? "Editar despesa" : "Nova despesa"} descricao="Despesas fixas ativas entram no rateio do preço das peças.">
        <FormDespesa key={dialogo.despesa?.id ?? "nova"} despesa={dialogo.despesa} categorias={categorias} aoTerminar={fechar} />
      </Dialogo>
    </>
  );
}
