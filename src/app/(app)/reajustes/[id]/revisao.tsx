"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { TabelaAprovacao, type ItemAprovado } from "@/components/produtos/aprovacao";
import { Botao } from "@/components/ui/botao";
import { CLASSE_ENTRADA } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import { montarContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { formatarMoeda } from "@/lib/formatos";
import { proporReajuste, type Arredondamento, type ProdutoRecalculo } from "@/lib/recalculo";
import { aprovarRelatorio, dispensarRelatorio } from "../acoes";

export interface LinhaRelatorio {
  produto_id: string;
  sugerido_antes: number | null;
  sugerido_depois: number | null;
}

export function RevisaoRelatorio({ eventoId, produtos, relatorio, entradas, revisado }: { eventoId: string; produtos: ProdutoRecalculo[]; relatorio: LinhaRelatorio[]; entradas: ContextoLojaEntrada; revisado: boolean }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [pendente, iniciar] = useTransition();
  const [arredondamento, setArredondamento] = useState<Arredondamento>("final_90");
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);
  // Proposta = preço sugerido de hoje (com as configurações atuais), arredondado para cima
  const propostas = useMemo(() => proporReajuste(produtos, ctx, { tipo: "sugerido" }, arredondamento), [produtos, ctx, arredondamento]);
  const rel = new Map(relatorio.map((r) => [r.produto_id, r]));
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const linhas = propostas.map((p) => {
    const r = rel.get(p.produto_id);
    return {
      produto: porId.get(p.produto_id)!,
      proposto: p.preco_novo,
      aviso: p.aviso,
      detalhe: r ? `sugerido ${formatarMoeda(r.sugerido_antes)} → ${formatarMoeda(r.sugerido_depois)}` : undefined,
    };
  });

  const aprovar = (itens: ItemAprovado[]) =>
    iniciar(async () => {
      const r = await aprovarRelatorio(eventoId, itens);
      if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
      notificar({ tipo: "sucesso", texto: `${r.mensagem} O histórico guardou os preços anteriores.` });
      router.refresh();
    });
  const dispensar = () => {
    if (!window.confirm("Marcar como revisado sem alterar nenhum preço?")) return;
    iniciar(async () => {
      const r = await dispensarRelatorio(eventoId);
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Pronto." } : { tipo: "erro", texto: r.erro });
      if (r.ok) router.push("/produtos");
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-linha px-4 py-3">
        <label className="flex items-center gap-2 text-sm text-texto-suave">
          Arredondar para cima
          <select className={`${CLASSE_ENTRADA} w-auto!`} value={arredondamento} onChange={(e) => setArredondamento(e.target.value as Arredondamento)}>
            <option value="final_90">Final ,90</option>
            <option value="inteiro">Reais inteiros</option>
            <option value="centavos">Sem arredondar</option>
          </select>
        </label>
      </div>
      <TabelaAprovacao
        key={arredondamento}
        linhas={linhas}
        entradas={entradas}
        aoAprovar={aprovar}
        aprovando={pendente}
        acoesExtras={
          !revisado && (
            <Botao variante="secundario" onClick={dispensar} disabled={pendente}>
              Dispensar sem mudar preços
            </Botao>
          )
        }
      />
    </>
  );
}
