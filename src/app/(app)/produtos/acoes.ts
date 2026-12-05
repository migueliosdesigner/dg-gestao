"use server";

import { revalidatePath } from "next/cache";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { errosPorCampo } from "@/lib/validacao/campos";
import { esquemaPrecoRapido, esquemaProduto, type EntradaProduto } from "@/lib/validacao/cadastros";

/**
 * Muda só o preço praticado de um produto, por ação explícita da proprietária.
 * `preco_esperado_centavos` é o preço que ela estava vendo: se mudou nesse meio-tempo, não grava.
 */
export async function atualizarPreco(entrada: { id: string; preco_praticado_centavos: string | number; preco_esperado_centavos: number | null }): Promise<ResultadoAcao> {
  const v = esquemaPrecoRapido.safeParse(entrada);
  if (!v.success) return { ok: false, erro: errosPorCampo(v.error).preco_praticado_centavos ?? "Preço inválido." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { id, preco_praticado_centavos, preco_esperado_centavos } = v.data;
  let q = sessao.supabase.from("produtos").update({ preco_praticado_centavos }).eq("id", id);
  q = preco_esperado_centavos === null ? q.is("preco_praticado_centavos", null) : q.eq("preco_praticado_centavos", preco_esperado_centavos);
  const { data, error } = await q.select("id");
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  if (!data || data.length === 0) return { ok: false, erro: "O preço deste produto mudou em outra tela. Recarregue a página e confira antes de alterar." };
  revalidatePath("/produtos");
  return { ok: true, mensagem: "Preço atualizado. O histórico guardou o valor anterior." };
}

export async function salvarProduto(entrada: EntradaProduto): Promise<ResultadoAcao<{ id: string }>> {
  const v = esquemaProduto.safeParse(entrada);
  if (!v.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(v.error) };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { variantes, ...produto } = v.data;
  const anterior = produto.id ? (await sessao.supabase.from("produtos").select("imagem_url").eq("id", produto.id).maybeSingle()).data : null;
  const { data, error } = await sessao.supabase.rpc("salvar_produto", {
    p_produto: produto,
    p_variantes: variantes,
  });
  if (error || !data) return { ok: false, erro: traduzirErroBanco(error) };
  // Foto trocada ou removida: apaga o arquivo antigo do Storage (falha aqui não desfaz o cadastro)
  const fotoAntiga = anterior?.imagem_url;
  if (fotoAntiga && fotoAntiga !== produto.imagem_url && !/^https?:\/\//.test(fotoAntiga)) {
    await sessao.supabase.storage.from("produtos").remove([fotoAntiga]);
  }
  revalidatePath("/produtos");
  revalidatePath(`/produtos/${data}`);
  return { ok: true, mensagem: produto.id ? "Produto salvo." : "Produto cadastrado.", dados: { id: data } };
}

export async function alternarProdutos(ids: string[], ativo: boolean): Promise<ResultadoAcao> {
  if (ids.length === 0) return { ok: false, erro: "Nenhum produto selecionado." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { error } = await sessao.supabase.from("produtos").update({ ativo }).in("id", ids);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/produtos");
  const n = ids.length;
  return { ok: true, mensagem: `${n} ${n === 1 ? "produto" : "produtos"} ${ativo ? "reativado(s)" : "desativado(s)"}.` };
}

export async function excluirProduto(id: string): Promise<ResultadoAcao> {
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data: prod } = await sessao.supabase.from("produtos").select("imagem_url").eq("id", id).maybeSingle();
  const { error } = await sessao.supabase.from("produtos").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  if (prod?.imagem_url && !/^https?:\/\//.test(prod.imagem_url)) {
    await sessao.supabase.storage.from("produtos").remove([prod.imagem_url]);
  }
  revalidatePath("/produtos");
  return { ok: true, mensagem: "Produto excluído." };
}
