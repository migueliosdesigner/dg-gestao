import { ArrowLeft, Scale } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EstadoVazio } from "@/components/ui/estado-vazio";
import { Etiqueta } from "@/components/ui/selo";
import { exigir } from "@/lib/dados/consultas";
import { formatarDataHora } from "@/lib/formatos";
import { obterSessao } from "@/lib/supabase/sessao";

export const metadata: Metadata = { title: "Relatórios de reajuste" };

const voltar = (
  <Link href="/produtos" className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto">
    <ArrowLeft size={13} aria-hidden /> Produtos
  </Link>
);

export default async function PaginaReajustes() {
  const { supabase } = await obterSessao();
  let eventos;
  try {
    eventos = exigir(
      await supabase.from("eventos_recalculo").select("id, origem, descricao, relatorio, aprovados, revisado_em, criado_em").order("criado_em", { ascending: false }).limit(100),
      "relatórios",
    );
  } catch (e) {
    return (
      <>
        <CabecalhoPagina titulo="Relatórios de reajuste" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const pendentes = eventos.filter((e) => !e.revisado_em);
  const revisados = eventos.filter((e) => e.revisado_em);

  const item = (e: (typeof eventos)[number]) => {
    const afetados = Array.isArray(e.relatorio) ? e.relatorio.length : 0;
    return (
      <li key={e.id}>
        <Link href={`/reajustes/${e.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-creme/50">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{e.descricao}</p>
            <p className="text-xs text-texto-suave">{formatarDataHora(e.criado_em)}</p>
          </div>
          <span className="text-sm text-texto-suave">
            {afetados} {afetados === 1 ? "produto" : "produtos"} · {e.aprovados.length} {e.aprovados.length === 1 ? "aprovado" : "aprovados"}
          </span>
          <Etiqueta tom={e.revisado_em ? "neutro" : "alerta"}>{e.revisado_em ? "Revisado" : "Pendente"}</Etiqueta>
        </Link>
      </li>
    );
  };

  return (
    <>
      <CabecalhoPagina titulo="Relatórios de reajuste" voltar={voltar} descricao="Quando custos, taxas ou despesas mudam, o sistema compara os preços sugeridos e guarda aqui. Nenhum preço muda sem a sua aprovação." />
      {eventos.length === 0 ? (
        <EstadoVazio icone={Scale} titulo="Nenhum relatório ainda" texto="Assim que você mudar uma despesa, taxa ou configuração que afete os preços, o relatório aparece aqui." />
      ) : (
        <div className="flex flex-col gap-5">
          {pendentes.length > 0 && (
            <Cartao>
              <h2 className="border-b border-linha px-5 py-3 font-serif text-xl font-semibold text-marrom">Esperando revisão</h2>
              <ul className="divide-y divide-linha">{pendentes.map(item)}</ul>
            </Cartao>
          )}
          {revisados.length > 0 && (
            <Cartao>
              <h2 className="border-b border-linha px-5 py-3 font-serif text-xl font-semibold text-marrom">Revisados</h2>
              <ul className="divide-y divide-linha">{revisados.map(item)}</ul>
            </Cartao>
          )}
        </div>
      )}
    </>
  );
}
