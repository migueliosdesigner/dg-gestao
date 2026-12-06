/** Resultado padrão das Server Actions (o formulário mostra erros por campo ou uma mensagem geral). */
export type ResultadoAcao<T = undefined> =
  | { ok: true; mensagem?: string; dados?: T }
  | { ok: false; erro: string; campos?: Record<string, string> };

export const ESTADO_INICIAL: ResultadoAcao = { ok: true };

interface ErroBanco {
  code?: string;
  message?: string;
  details?: string | null;
}

/** A função do banco não existe (migration nova ainda não aplicada): dá para cair na versão anterior. */
export function funcaoAusente(erro: ErroBanco | null | undefined): boolean {
  return erro?.code === "PGRST202" || erro?.code === "42883";
}

/** Traduz erros do Postgres/PostgREST para mensagens que a proprietária entende. */
export function traduzirErroBanco(erro: ErroBanco | null | undefined): string {
  if (!erro) return "Não foi possível salvar. Tente de novo.";
  switch (erro.code) {
    case "23505":
      if (erro.message?.includes("sku")) return "Já existe um produto ou variante com esse código (SKU).";
      return "Já existe um cadastro com esse nome ou código.";
    case "23503":
      return "Esse registro está sendo usado em outro cadastro e não pode ser apagado. Desative-o em vez de apagar.";
    case "23514":
      return "Algum valor está fora do permitido (por exemplo, percentual de 100% ou mais, ou valor negativo).";
    case "42501":
      return "Sem permissão. Entre de novo no sistema.";
    case "PGRST202":
    case "PGRST205":
    case "42P01":
    case "42883":
      return "O banco ainda não está atualizado: aplique as migrations do Supabase (veja o README).";
    case "P0001": {
      const m = erro.message ?? "";
      return m.charAt(0).toUpperCase() + m.slice(1) + (m.endsWith(".") ? "" : ".");
    }
    default:
      if (erro.message?.toLowerCase().includes("fetch failed")) return "Sem conexão com o banco. Confira a internet e tente de novo.";
      return "Não foi possível salvar. Tente de novo.";
  }
}
