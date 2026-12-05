import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { FalhaCarregamento } from "@/components/comum/falha-carregamento";
import { Aviso } from "@/components/ui/aviso";
import { Cartao } from "@/components/ui/cartao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { exigir } from "@/lib/dados/consultas";
import { carregarLoja } from "@/lib/dados/loja";
import { produtoParaRecalculo } from "@/lib/dados/mapeadores";
import { formatarDataHora } from "@/lib/formatos";
import { obterSessao } from "@/lib/supabase/sessao";
import { RevisaoRelatorio, type LinhaRelatorio } from "./revisao";

export const metadata: Metadata = { title: "Revisar reajuste" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const voltar = (
  <Link href="/reajustes" className="inline-flex items-center gap-1 text-xs font-semibold text-texto-suave hover:text-texto">
    <ArrowLeft size={13} aria-hidden /> Relatórios de reajuste
  </Link>
);

function linhasDoRelatorio(json: unknown): LinhaRelatorio[] {
  if (!Array.isArray(json)) return [];
  return json
    .filter((l): l is Record<string, unknown> => typeof l === "object" && l !== null && typeof (l as { produto_id?: unknown }).produto_id === "string")
    .map((l) => ({
      produto_id: l.produto_id as string,
      sugerido_antes: typeof l.sugerido_antes === "number" ? l.sugerido_antes : null,
      sugerido_depois: typeof l.sugerido_depois === "number" ? l.sugerido_depois : null,
    }));
}

export default async function PaginaRevisarReajuste({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await obterSessao();
  let dados;
  try {
    const ev = await supabase.from("eventos_recalculo").select("*").eq("id", id).maybeSingle();
    if (ev.error) exigir(ev, "relatório");
    if (!ev.data) notFound();
    const relatorio = linhasDoRelatorio(ev.data.relatorio);
    const ids = relatorio.map((r) => r.produto_id);
    const [loja, produtos] = await Promise.all([
      carregarLoja(supabase),
      ids.length > 0 ? supabase.from("produtos").select("*").in("id", ids).then((r) => exigir(r, "produtos")) : Promise.resolve([]),
    ]);
    dados = { evento: ev.data, relatorio, loja, produtos };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // notFound()
    return (
      <>
        <CabecalhoPagina titulo="Revisar reajuste" voltar={voltar} />
        <FalhaCarregamento erro={e} />
      </>
    );
  }
  const { evento, relatorio, loja, produtos } = dados;
  const removidos = relatorio.length - produtos.length;

  return (
    <>
      <CabecalhoPagina titulo="Revisar reajuste" voltar={voltar} descricao={`${evento.descricao} · ${formatarDataHora(evento.criado_em)}`} />
      <div className="mb-5 flex flex-col gap-3">
        {evento.revisado_em ? (
          <Aviso tipo="info">
            Revisado em {formatarDataHora(evento.revisado_em)}. {evento.aprovados.length} {evento.aprovados.length === 1 ? "preço aprovado" : "preços aprovados"}. Você ainda pode aprovar outros.
          </Aviso>
        ) : (
          <Aviso tipo="alerta">O preço sugerido destes produtos mudou. Os preços novos propostos usam as configurações de hoje. Nada muda até você aprovar.</Aviso>
        )}
        {removidos > 0 && <Aviso tipo="info">{removidos} produto(s) do relatório foram excluídos depois e não aparecem aqui.</Aviso>}
      </div>
      <Cartao className="overflow-hidden">
        <RevisaoRelatorio eventoId={evento.id} produtos={produtos.map(produtoParaRecalculo)} relatorio={relatorio} entradas={loja.entradas} revisado={!!evento.revisado_em} />
      </Cartao>
    </>
  );
}
