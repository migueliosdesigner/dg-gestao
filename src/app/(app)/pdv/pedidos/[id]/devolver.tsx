"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Botao } from "@/components/ui/botao";
import { AreaTexto, CaixaMarcacao, CLASSE_ENTRADA } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import { formatarMoeda } from "@/lib/formatos";
import { totalDevolvido, type ItemVendido } from "@/lib/pdv/devolucoes";
import { registrarDevolucao } from "../../acoes";

export interface ItemParaDevolver extends ItemVendido {
  descricao: string;
  /** Quanto ainda pode voltar (vendido − já devolvido). */
  restante: number;
}

type Escolha = "troca" | "reembolso" | "vale";

const OPCOES: { valor: Escolha; titulo: string; texto: string }[] = [
  { valor: "troca", titulo: "Trocar por outra peça", texto: "O valor vira crédito e você já escolhe a peça nova na tela de venda." },
  { valor: "reembolso", titulo: "Devolver o dinheiro", texto: "A cliente recebe o valor de volta (Pix, dinheiro ou estorno no cartão)." },
  { valor: "vale", titulo: "Deixar um vale para depois", texto: "O valor fica guardado como vale-troca para a próxima compra." },
];

export function DevolverPedido({ pedidoId, numero, itens, descontoPedidoCentavos, formas }: { pedidoId: string; numero: number; itens: ItemParaDevolver[]; descontoPedidoCentavos: number; formas: { id: string; nome: string }[] }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [aberto, setAberto] = useState(false);
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [defeito, setDefeito] = useState<Record<string, boolean>>({});
  const [escolha, setEscolha] = useState<Escolha>("troca");
  const [formaId, setFormaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [chave, setChave] = useState(() => crypto.randomUUID());
  const [pendente, iniciar] = useTransition();

  const disponiveis = itens.filter((i) => i.restante > 0);
  if (disponiveis.length === 0) return null;

  const selecao = disponiveis.filter((i) => (qtd[i.id] ?? 0) > 0).map((i) => ({ itemId: i.id, quantidade: qtd[i.id]! }));
  const valor = totalDevolvido(itens, descontoPedidoCentavos, selecao);
  const mudar = (id: string, d: number, max: number) => setQtd((q) => ({ ...q, [id]: Math.max(0, Math.min(max, (q[id] ?? 0) + d)) }));

  const abrir = () => {
    // Uma peça só: já vem marcada
    setQtd(disponiveis.length === 1 && disponiveis[0]!.restante === 1 ? { [disponiveis[0]!.id]: 1 } : {});
    setDefeito({});
    setErro(null);
    setChave(crypto.randomUUID());
    setAberto(true);
  };

  const confirmar = () => {
    setErro(null);
    if (selecao.length === 0) return setErro("Escolha quais peças voltaram.");
    if (escolha === "reembolso" && !formaId) return setErro("Escolha como o dinheiro volta para a cliente.");
    iniciar(async () => {
      const r = await registrarDevolucao({
        chave,
        pedido_id: pedidoId,
        tipo: escolha === "troca" ? "troca" : "devolucao",
        destino: escolha === "reembolso" ? "reembolso" : "vale",
        forma_pagamento_id: escolha === "reembolso" ? formaId : null,
        motivo,
        itens: selecao.map((s) => ({ pedido_item_id: s.itemId, quantidade: s.quantidade, voltou_estoque: !defeito[s.itemId] })),
      });
      if (!r.ok) {
        setErro(r.erro);
        return;
      }
      setAberto(false);
      if (escolha === "troca" && r.dados) {
        notificar({ tipo: "sucesso", texto: `Crédito de ${formatarMoeda(r.dados.valorCentavos)} pronto. Escolha a peça nova.` });
        router.push(`/pdv?vale=${r.dados.id}`);
        return;
      }
      notificar({ tipo: "sucesso", texto: r.mensagem ?? "Devolução registrada." });
      router.refresh();
    });
  };

  return (
    <>
      <Botao variante="secundario" onClick={abrir}>
        <RotateCcw size={16} aria-hidden /> Troca ou devolução
      </Botao>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo={`Troca ou devolução · pedido #${numero}`} largura="sm:max-w-lg">
        <div className="space-y-5 text-sm">
          <section>
            <h3 className="mb-2 font-semibold">Quais peças voltaram?</h3>
            <ul className="space-y-2">
              {disponiveis.map((i) => {
                const n = qtd[i.id] ?? 0;
                return (
                  <li key={i.id} className={`rounded-xl border p-3 ${n > 0 ? "border-marrom bg-creme/60" : "border-linha"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold leading-snug">{i.descricao}</p>
                        <p className="text-xs text-texto-suave">
                          {i.restante < i.quantidade ? `${i.restante} de ${i.quantidade} ainda podem voltar` : `${i.quantidade} vendida(s)`}
                        </p>
                      </div>
                      <div className="flex h-11 shrink-0 items-center rounded-lg border border-linha bg-papel">
                        <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label={`Menos ${i.descricao}`} onClick={() => mudar(i.id, -1, i.restante)}>
                          <Minus size={16} aria-hidden />
                        </button>
                        <span className="numeros w-6 text-center font-semibold">{n}</span>
                        <button type="button" className="flex size-11 items-center justify-center text-texto-suave" aria-label={`Mais ${i.descricao}`} onClick={() => mudar(i.id, 1, i.restante)}>
                          <Plus size={16} aria-hidden />
                        </button>
                      </div>
                    </div>
                    {n > 0 && (
                      <div className="mt-2">
                        <CaixaMarcacao rotulo="Veio com defeito (não volta para o estoque)" checked={!!defeito[i.id]} onChange={(e) => setDefeito((d) => ({ ...d, [i.id]: e.target.checked }))} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 font-semibold">O que a cliente prefere?</h3>
            <div className="space-y-2">
              {OPCOES.map((o) => (
                <label key={o.valor} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${escolha === o.valor ? "border-marrom bg-creme/60" : "border-linha"}`}>
                  <input type="radio" name="escolha" className="mt-1 size-4 accent-[var(--marrom)]" checked={escolha === o.valor} onChange={() => setEscolha(o.valor)} />
                  <span>
                    <span className="block font-semibold">{o.titulo}</span>
                    <span className="text-xs text-texto-suave">{o.texto}</span>
                  </span>
                </label>
              ))}
            </div>
            {escolha === "reembolso" && (
              <label className="mt-3 block text-xs font-semibold">
                Como o dinheiro volta
                <select className={`${CLASSE_ENTRADA} mt-1 h-11`} value={formaId} onChange={(e) => setFormaId(e.target.value)}>
                  <option value="">Escolha</option>
                  {formas.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <AreaTexto rotulo="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: não serviu, cor diferente, defeito na costura" rows={2} />

          {valor > 0 && (
            <Aviso tipo="info" titulo={`Valor: ${formatarMoeda(valor)}`}>
              É o que a cliente pagou por essas peças, já com a parte do desconto do pedido. Sai do faturamento do dia de hoje; a venda original continua no histórico.
            </Aviso>
          )}
          {erro && (
            <p className="font-semibold text-erro" role="alert">
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Botao variante="secundario" onClick={() => setAberto(false)}>
              Voltar
            </Botao>
            <Botao carregando={pendente} onClick={confirmar}>
              {escolha === "troca" ? "Registrar e escolher peça nova" : "Registrar devolução"}
            </Botao>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
