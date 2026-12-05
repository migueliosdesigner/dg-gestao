"use client";

import { Target } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Botao } from "@/components/ui/botao";
import { AreaTexto, Campo, CampoMoeda, centavosParaTexto } from "@/components/ui/campo";
import { Dialogo } from "@/components/ui/dialogo";
import { useNotificar } from "@/components/ui/notificacoes";
import { nomeDoMes } from "@/lib/relatorios/periodo";
import { removerMeta, salvarMeta } from "./acoes";

export interface MetaAtual {
  faturamentoCentavos: number;
  pecas: number | null;
  observacoes: string | null;
}

/** Botão + janela para definir a meta do mês. Só grava ao clicar em "Salvar meta". */
export function EditarMeta({ mes, meta, sugestaoCentavos }: { mes: string; meta: MetaAtual | null; sugestaoCentavos: number | null }) {
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState("");
  const [pecas, setPecas] = useState("");
  const [obs, setObs] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [pendente, iniciar] = useTransition();
  const notificar = useNotificar();
  const router = useRouter();

  function abrir() {
    setValor(meta ? centavosParaTexto(meta.faturamentoCentavos) : "");
    setPecas(meta?.pecas ? String(meta.pecas) : "");
    setObs(meta?.observacoes ?? "");
    setErros({});
    setAberto(true);
  }

  function salvar() {
    iniciar(async () => {
      const r = await salvarMeta({ mes, faturamento_centavos: valor, pecas, observacoes: obs });
      if (!r.ok) {
        setErros(r.campos ?? {});
        notificar({ tipo: "erro", texto: r.erro });
        return;
      }
      notificar({ tipo: "sucesso", texto: r.mensagem ?? "Meta salva." });
      setAberto(false);
      router.refresh();
    });
  }

  function remover() {
    iniciar(async () => {
      const r = await removerMeta(mes);
      notificar(r.ok ? { tipo: "sucesso", texto: r.mensagem ?? "Meta removida." } : { tipo: "erro", texto: r.erro });
      if (r.ok) {
        setAberto(false);
        router.refresh();
      }
    });
  }

  return (
    <>
      <Botao variante="secundario" tamanho="sm" onClick={abrir}>
        <Target size={15} aria-hidden /> {meta ? "Editar meta" : "Definir meta"}
      </Botao>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo={`Meta de ${nomeDoMes(mes)}`} descricao="Quanto você quer faturar no mês. Serve para acompanhar o ritmo de vendas no dashboard.">
        <div className="space-y-4 px-5 py-4">
          <CampoMoeda rotulo="Faturamento do mês" obrigatorio valor={valor} aoMudar={setValor} erro={erros.faturamento_centavos} />
          {sugestaoCentavos !== null && (
            <button type="button" className="text-xs text-texto-suave underline decoration-dotted hover:text-marrom" onClick={() => setValor(centavosParaTexto(sugestaoCentavos))}>
              Usar o ponto de equilíbrio do mês ({centavosParaTexto(sugestaoCentavos)})
            </button>
          )}
          <Campo rotulo="Peças vendidas (opcional)" inputMode="numeric" value={pecas} onChange={(e) => setPecas(e.target.value)} erro={erros.pecas} />
          <AreaTexto rotulo="Observações (opcional)" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} erro={erros.observacoes} />
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            {meta ? (
              <Botao variante="fantasma" onClick={remover} disabled={pendente}>
                Remover meta
              </Botao>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Botao variante="secundario" onClick={() => setAberto(false)} disabled={pendente}>
                Cancelar
              </Botao>
              <Botao onClick={salvar} carregando={pendente}>
                Salvar meta
              </Botao>
            </div>
          </div>
        </div>
      </Dialogo>
    </>
  );
}
