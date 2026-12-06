"use server";

import { revalidatePath } from "next/cache";
import { funcaoAusente, traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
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
  const { variantes, fotos, ...dadosProduto } = v.data;
  // A foto principal é sempre a primeira da lista, quando a lista vem junto
  const produto = fotos ? { ...dadosProduto, imagem_url: fotos[0] ?? null } : dadosProduto;
  const anterior = produto.id ? (await sessao.supabase.from("produtos").select("*").eq("id", produto.id).maybeSingle()).data : null;
  // Variante existente nunca recebe quantidade por aqui (soma de estoque é em Estoque → Entrada).
  const comQuantidade = variantes.map((v) => ({ ...v, quantidade_inicial: v.id ? 0 : v.quantidade_inicial }));
  const temEstoque = comQuantidade.some((v) => v.quantidade_inicial > 0);
  let r = await sessao.supabase.rpc("salvar_produto_com_estoque", { p_produto: produto, p_variantes: comQuantidade });
  let semEstoque = false;
  if (funcaoAusente(r.error)) {
    // Banco sem a migration 0008: salva a peça e avisa que a quantidade precisa de entrada manual.
    r = await sessao.supabase.rpc("salvar_produto", { p_produto: produto, p_variantes: variantes });
    semEstoque = temEstoque && !r.error;
  }
  const { data, error } = r;
  if (error || !data) return { ok: false, erro: traduzirErroBanco(error) };
  // Lista de fotos (migration 0009). Sem a coluna, fica só a principal.
  let avisoFotos = false;
  if (fotos) {
    const { error: erroFotos } = await sessao.supabase.from("produtos").update({ fotos }).eq("id", data);
    avisoFotos = !!erroFotos && fotos.length > 1;
  }
  // Fotos trocadas ou removidas: apaga os arquivos antigos do Storage (falha aqui não desfaz o cadastro)
  const fotosAnteriores = (anterior as { fotos?: string[] } | null)?.fotos ?? [];
  const ficam = new Set([produto.imagem_url, ...(fotos ?? fotosAnteriores)].filter(Boolean));
  const antigas = [...new Set([anterior?.imagem_url, ...fotosAnteriores])].filter(
    (c): c is string => !!c && !ficam.has(c) && !/^https?:\/\//.test(c),
  );
  if (antigas.length) await sessao.supabase.storage.from("produtos").remove(antigas);
  revalidatePath("/produtos");
  revalidatePath(`/produtos/${data}`);
  revalidatePath("/estoque");
  revalidatePath("/pdv");
  const mensagem = avisoFotos
    ? "Peça salva só com a foto principal: o banco precisa da atualização 0009 para guardar várias fotos."
    : semEstoque
    ? "Peça salva, mas as quantidades não entraram: o banco precisa da atualização 0008. Dê entrada em Estoque."
    : produto.id
      ? "Produto salvo."
      : temEstoque
        ? "Peça cadastrada com o estoque."
        : "Produto cadastrado.";
  return { ok: true, mensagem, dados: { id: data } };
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
  const { data: prod } = await sessao.supabase.from("produtos").select("*").eq("id", id).maybeSingle();
  const { error } = await sessao.supabase.from("produtos").delete().eq("id", id);
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  const arquivos = [...new Set([prod?.imagem_url, ...((prod as { fotos?: string[] } | null)?.fotos ?? [])])].filter((c): c is string => !!c && !/^https?:\/\//.test(c));
  if (arquivos.length) await sessao.supabase.storage.from("produtos").remove(arquivos);
  revalidatePath("/produtos");
  return { ok: true, mensagem: "Produto excluído." };
}
