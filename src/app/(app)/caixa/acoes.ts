"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { resumirCaixa } from "@/lib/caixa/resumo";
import { carregarCaixa } from "@/lib/dados/caixa";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";
import { zTextoOpcional } from "@/lib/validacao/campos";

const esquemaFechamento = z.object({
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  abertura_centavos: z.number().int().nonnegative("O troco inicial não pode ser negativo."),
  retiradas_centavos: z.number().int().nonnegative("As retiradas não podem ser negativas."),
  contado_dinheiro_centavos: z.number().int().nonnegative("Conte o dinheiro da gaveta (zero se não houver)."),
  observacoes: zTextoOpcional(500),
});

/** Salva (ou refaz) o fechamento do dia. O esperado é recalculado aqui, com as vendas gravadas no banco. */
export async function fecharCaixa(dados: unknown): Promise<ResultadoAcao<{ diferenca: number }>> {
  const v = esquemaFechamento.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira os valores." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const d = v.data;
  const caixa = await carregarCaixa(sessao.supabase, d.dia);
  if (!caixa.disponivel) return { ok: false, erro: "O fechamento de caixa precisa da atualização do banco (migration 0010)." };
  const r = resumirCaixa({ pagamentos: caixa.pagamentos, reembolsos: caixa.reembolsos, vendas: caixa.vendas, aberturaCentavos: d.abertura_centavos, retiradasCentavos: d.retiradas_centavos });
  const { error } = await sessao.supabase.from("fechamentos_caixa").upsert(
    {
      dia: d.dia,
      abertura_centavos: d.abertura_centavos,
      retiradas_centavos: d.retiradas_centavos,
      contado_dinheiro_centavos: d.contado_dinheiro_centavos,
      esperado_dinheiro_centavos: r.esperadoDinheiroCentavos,
      observacoes: d.observacoes,
      resumo: { formas: r.formas.map((f) => ({ forma: f.forma, entrou: f.entrouCentavos, saiu: f.saiuCentavos, liquido: f.liquidoCentavos })), recebido: r.recebidoCentavos, devolvido: r.devolvidoCentavos, vale: r.valeUsadoCentavos, vendas: r.vendas },
    },
    { onConflict: "owner_id,dia" },
  );
  if (error) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/caixa");
  const diferenca = d.contado_dinheiro_centavos - r.esperadoDinheiroCentavos;
  return { ok: true, mensagem: diferenca === 0 ? "Caixa fechado. Bateu certinho." : "Caixa fechado com diferença anotada.", dados: { diferenca } };
}
