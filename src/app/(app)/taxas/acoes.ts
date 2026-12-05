"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { carregarLoja, registrarImpacto } from "@/lib/dados/loja";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo, formParaObjeto } from "@/lib/validacao/campos";
import { esquemaCanal, esquemaFormaPagamento } from "@/lib/validacao/cadastros";

type Impacto = { eventoId: string; afetados: number } | null;

export async function salvarFormaPagamento(_: ResultadoAcao<Impacto>, fd: FormData): Promise<ResultadoAcao<Impacto>> {
  const v = esquemaFormaPagamento.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase } = sessao;
  const antes = (await carregarLoja(supabase)).contexto;
  const { id, ...campos } = v.data;

  // Só uma forma pode ser a padrão da precificação
  if (campos.padrao_precificacao) {
    const q = supabase.from("formas_pagamento").update({ padrao_precificacao: false }).eq("padrao_precificacao", true);
    const { error } = id ? await q.neq("id", id) : await q;
    if (error) return { ok: false, erro: traduzirErroBanco(error) };
  }
  const r = id
    ? await supabase.from("formas_pagamento").update(campos).eq("id", id).select("id").single()
    : await supabase.from("formas_pagamento").insert(campos).select("id").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };

  const impacto = await registrarImpacto(supabase, antes, "forma_pagamento", r.data.id, `Forma de pagamento ${id ? "alterada" : "cadastrada"}: ${campos.nome}`);
  revalidatePath("/taxas");
  return { ok: true, mensagem: "Forma de pagamento salva.", dados: impacto };
}

export async function salvarCanal(_: ResultadoAcao<Impacto>, fd: FormData): Promise<ResultadoAcao<Impacto>> {
  const v = esquemaCanal.safeParse(formParaObjeto(fd));
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { supabase } = sessao;
  const antes = (await carregarLoja(supabase)).contexto;
  const { id, ...campos } = v.data;

  if (campos.padrao_precificacao) {
    const q = supabase.from("canais_venda").update({ padrao_precificacao: false }).eq("padrao_precificacao", true);
    const { error } = id ? await q.neq("id", id) : await q;
    if (error) return { ok: false, erro: traduzirErroBanco(error) };
  }
  const r = id
    ? await supabase.from("canais_venda").update(campos).eq("id", id).select("id").single()
    : await supabase.from("canais_venda").insert(campos).select("id").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };

  const impacto = await registrarImpacto(supabase, antes, "canal", r.data.id, `Canal ${id ? "alterado" : "cadastrado"}: ${campos.nome}`);
  revalidatePath("/taxas");
  return { ok: true, mensagem: "Canal salvo.", dados: impacto };
}

export async function excluirTaxa(tabela: "formas_pagamento" | "canais_venda", id: string): Promise<ResultadoAcao<Impacto>> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const antes = (await carregarLoja(sessao.supabase)).contexto;
  const r = await sessao.supabase.from(tabela).delete().eq("id", id).select("nome").single();
  if (r.error || !r.data) return { ok: false, erro: traduzirErroBanco(r.error) };
  const impacto = await registrarImpacto(sessao.supabase, antes, tabela === "canais_venda" ? "canal" : "forma_pagamento", null, `Excluído: ${r.data.nome}`);
  revalidatePath("/taxas");
  return { ok: true, mensagem: "Excluído.", dados: impacto };
}
