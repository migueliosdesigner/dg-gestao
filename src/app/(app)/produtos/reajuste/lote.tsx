"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { TabelaAprovacao, type ItemAprovado } from "@/components/produtos/aprovacao";
import { CabecalhoCartao, Cartao } from "@/components/ui/cartao";
import { CampoMoeda, CampoPercentual, Selecao } from "@/components/ui/campo";
import { useNotificar } from "@/components/ui/notificacoes";
import { montarContextoLoja, type ContextoLojaEntrada } from "@/lib/financeiro/contexto";
import { percentualParaDecimal, reaisParaCentavos, formatarMoeda, formatarPercentual } from "@/lib/formatos";
import { proporReajuste, type Arredondamento, type ProdutoRecalculo, type RegraReajuste } from "@/lib/recalculo";
import { aplicarReajusteLote } from "../../reajustes/acoes";

type TipoRegra = "sugerido" | "aumento" | "reducao" | "preco";

export function ReajusteLote({ produtos, entradas }: { produtos: ProdutoRecalculo[]; entradas: ContextoLojaEntrada }) {
  const router = useRouter();
  const notificar = useNotificar();
  const [aplicando, iniciar] = useTransition();
  const [tipo, setTipo] = useState<TipoRegra>("sugerido");
  const [percentual, setPercentual] = useState("10");
  const [preco, setPreco] = useState("");
  const [arredondamento, setArredondamento] = useState<Arredondamento>("final_90");
  const ctx = useMemo(() => montarContextoLoja(entradas), [entradas]);

  const regra: RegraReajuste | null = useMemo(() => {
    if (tipo === "sugerido") return { tipo: "sugerido" };
    if (tipo === "preco") {
      const c = reaisParaCentavos(preco);
      return c !== null && c > 0 ? { tipo: "preco", precoCentavos: c } : null;
    }
    const d = percentualParaDecimal(percentual);
    if (d === null || d <= 0 || d >= 1) return null;
    return { tipo: "percentual", percentual: tipo === "aumento" ? d : -d };
  }, [tipo, percentual, preco]);

  const propostas = useMemo(() => (regra ? proporReajuste(produtos, ctx, regra, arredondamento) : []), [produtos, ctx, regra, arredondamento]);
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const linhas = propostas.map((p) => ({ produto: porId.get(p.produto_id)!, proposto: p.preco_novo, aviso: p.aviso }));
  const chave = JSON.stringify([regra, arredondamento]);

  const descricao = () => {
    const arr = { centavos: "", final_90: ", final ,90", inteiro: ", reais inteiros" }[arredondamento];
    if (!regra) return "Reajuste em lote";
    if (regra.tipo === "sugerido") return `Reajuste em lote: aplicar preço sugerido${arr}`;
    if (regra.tipo === "preco") return `Reajuste em lote: preço fixo de ${formatarMoeda(regra.precoCentavos)}`;
    return `Reajuste em lote: ${regra.percentual > 0 ? "+" : "−"}${formatarPercentual(Math.abs(regra.percentual), 1)}${arr}`;
  };

  const aprovar = (itens: ItemAprovado[]) =>
    iniciar(async () => {
      const r = await aplicarReajusteLote(descricao(), itens);
      if (!r.ok) return notificar({ tipo: "erro", texto: r.erro });
      notificar({ tipo: "sucesso", texto: `${r.mensagem} O histórico guardou os preços anteriores.` });
      router.push("/produtos");
    });

  return (
    <div className="flex flex-col gap-5">
      <Cartao>
        <CabecalhoCartao titulo="Regra do reajuste" descricao="Nada muda até você aprovar. Os preços abaixo são uma prévia." />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Selecao rotulo="O que fazer" value={tipo} onChange={(e) => setTipo(e.target.value as TipoRegra)}>
            <option value="sugerido">Aplicar o preço sugerido</option>
            <option value="aumento">Aumentar em %</option>
            <option value="reducao">Reduzir em %</option>
            <option value="preco">Mesmo preço para todos</option>
          </Selecao>
          {(tipo === "aumento" || tipo === "reducao") && <CampoPercentual rotulo="Percentual" valor={percentual} aoMudar={setPercentual} erro={regra ? undefined : "Use um valor entre 0 e 100%."} />}
          {tipo === "preco" && <CampoMoeda rotulo="Preço" valor={preco} aoMudar={setPreco} />}
          {tipo !== "preco" && (
            <Selecao rotulo="Arredondar para cima" value={arredondamento} onChange={(e) => setArredondamento(e.target.value as Arredondamento)} ajuda="Sempre para cima, para não ficar abaixo do alvo.">
              <option value="final_90">Final ,90 (ex.: 89,90)</option>
              <option value="inteiro">Reais inteiros (ex.: 90,00)</option>
              <option value="centavos">Sem arredondar</option>
            </Selecao>
          )}
        </div>
      </Cartao>
      <Cartao className="overflow-hidden">
        <CabecalhoCartao titulo={`${produtos.length} ${produtos.length === 1 ? "produto" : "produtos"}`} descricao="Aumentos já vêm marcados; reduções você marca se quiser. Dá para editar cada preço novo." />
        <TabelaAprovacao key={chave} linhas={linhas} entradas={entradas} aoAprovar={aprovar} aprovando={aplicando} marcarReducoes={tipo === "reducao" || tipo === "preco"} />
      </Cartao>
    </div>
  );
}
