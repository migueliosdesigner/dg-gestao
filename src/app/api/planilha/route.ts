import { carregarDadosExportacao } from "@/lib/dados/exportacao";
import { montarPlanilha, planilhaEmBytes } from "@/lib/planilha/exportar";
import { criarClienteServidor } from "@/lib/supabase/server";

/** GET /api/planilha → .xlsx no formato da planilha original, com os dados reais da sessão. */
export async function GET() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return new Response("Sessão expirada. Entre de novo.", { status: 401 });
  try {
    const dados = await carregarDadosExportacao(supabase);
    const bytes = planilhaEmBytes(montarPlanilha(dados));
    const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="dg-gestao-${dia}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "erro desconhecido";
    return new Response(`Não foi possível gerar a planilha: ${msg}`, { status: 500 });
  }
}
