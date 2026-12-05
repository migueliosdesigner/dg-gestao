"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";

const esquemaItens = z
  .array(
    z.object({
      produto_id: z.uuid(),
      preco_novo_centavos: z.number().int().positive("O preço novo precisa ser maior que zero."),
      preco_esperado_centavos: z.number().int().nullable(),
    }),
  )
  .min(1, "Marque pelo menos um preço.")
  .max(2000);

type Itens = z.input<typeof esquemaItens>;

function revalidar(eventoId?: string) {
  revalidatePath("/produtos");
  revalidatePath("/reajustes");
  if (eventoId) revalidatePath(`/reajustes/${eventoId}`);
}

/** Aprova preços de um relatório de impacto já existente. */
export async function aprovarRelatorio(eventoId: string, itens: Itens): Promise<ResultadoAcao> {
  const v = esquemaItens.safeParse(itens);
  if (!v.success || !z.uuid().safeParse(eventoId).success) return { ok: false, erro: v.error?.issues[0]?.message ?? "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.rpc("aplicar_reajuste", { p_evento_id: eventoId, p_itens: v.data });
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar(eventoId);
  return { ok: true, mensagem: `${data} ${data === 1 ? "preço atualizado" : "preços atualizados"}.` };
}

/** Reajuste em lote: grava o relatório e aplica os preços aprovados numa só ação. */
export async function aplicarReajusteLote(descricao: string, itens: Itens): Promise<ResultadoAcao<{ eventoId: string }>> {
  const v = esquemaItens.safeParse(itens);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase } = sessao;
  const relatorio = v.data.map((i) => ({ produto_id: i.produto_id, preco_praticado: i.preco_esperado_centavos, preco_proposto: i.preco_novo_centavos }));
  const ev = await supabase
    .from("eventos_recalculo")
    .insert({ origem: "reajuste_lote", descricao: descricao.slice(0, 200), relatorio })
    .select("id")
    .single();
  if (ev.error || !ev.data) return { ok: false, erro: traduzirErroBanco(ev.error) };
  const { data, error } = await supabase.rpc("aplicar_reajuste", { p_evento_id: ev.data.id, p_itens: v.data });
  if (error) {
    // Nada foi aplicado (a função é atômica): remove o relatório vazio
    await supabase.from("eventos_recalculo").delete().eq("id", ev.data.id);
    return { ok: false, erro: traduzirErroBanco(error) };
  }
  revalidar(ev.data.id);
  return { ok: true, mensagem: `${data} ${data === 1 ? "preço atualizado" : "preços atualizados"}.`, dados: { eventoId: ev.data.id } };
}

/** Marca o relatório como revisado sem mudar preço nenhum. */
export async function dispensarRelatorio(eventoId: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("eventos_recalculo").update({ revisado_em: new Date().toISOString() }).eq("id", eventoId);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidar(eventoId);
  return { ok: true, mensagem: "Relatório marcado como revisado. Nenhum preço foi alterado." };
}
