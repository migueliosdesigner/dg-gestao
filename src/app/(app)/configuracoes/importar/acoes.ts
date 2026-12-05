"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { traduzirErroBanco, type ResultadoAcao } from "@/lib/acoes";
import { ERRO_SESSAO, sessaoDaAcao } from "@/lib/supabase/sessao";

const centavos = z.number().int().nonnegative().nullable();
const esquema = z.object({
  modo_conflito: z.enum(["atualizar", "pular"]),
  produtos: z
    .array(
      z.object({
        sku: z.string().trim().min(1).max(60),
        nome: z.string().trim().min(1).max(120),
        categoria: z.string().trim().max(60).nullable(),
        fornecedor: z.string().trim().max(120).nullable(),
        custo_aquisicao_centavos: centavos,
        frete_rateado_centavos: z.number().int().nonnegative(),
        outros_custos_centavos: z.number().int().nonnegative(),
        margem_desejada: z.number().min(0).lt(1).nullable(),
        preco_praticado_centavos: z.number().int().positive().nullable(),
      }),
    )
    .min(1, "Nenhum produto válido para importar.")
    .max(5000, "Importe no máximo 5.000 produtos por vez."),
});

export interface ResumoImportacao {
  produtos_criados: number;
  produtos_atualizados: number;
  produtos_pulados: number;
  fornecedores_criados: number;
  categorias_criadas: number;
}

export async function importarPlanilha(dados: z.input<typeof esquema>): Promise<ResultadoAcao<ResumoImportacao>> {
  const v = esquema.safeParse(dados);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
  const sessao = await sessaoDaAcao();
  if (!sessao) return ERRO_SESSAO;
  const { data, error } = await sessao.supabase.rpc("importar_planilha", { p_dados: v.data });
  if (error || !data) return { ok: false, erro: traduzirErroBanco(error) };
  revalidatePath("/produtos");
  revalidatePath("/fornecedores");
  return { ok: true, mensagem: "Importação concluída.", dados: data as unknown as ResumoImportacao };
}
