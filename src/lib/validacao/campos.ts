import { z } from "zod";
import { percentualParaDecimal, reaisParaCentavos } from "@/lib/formatos";

/** Texto opcional: vazio vira null. */
export const zTextoOpcional = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const zTextoObrigatorio = (rotulo: string, max = 200) =>
  z.string({ error: `Informe ${rotulo}.` }).trim().min(1, `Informe ${rotulo}.`).max(max, `Use no máximo ${max} caracteres.`);

/** UUID opcional vindo de <select>: "" vira null. */
export const zIdOpcional = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s ? s : null))
  .pipe(z.uuid("Opção inválida.").nullable());

/** Valor em reais digitado ("1.234,56") → centavos. Vazio → null (se opcional). */
export function zMoeda(o: { obrigatorio?: boolean; rotulo?: string; permitirZero?: boolean } & { obrigatorio: true }): z.ZodType<number, unknown>;
export function zMoeda(o?: { obrigatorio?: boolean; rotulo?: string; permitirZero?: boolean }): z.ZodType<number | null, unknown>;
export function zMoeda({ obrigatorio = false, rotulo = "o valor", permitirZero = true }: { obrigatorio?: boolean; rotulo?: string; permitirZero?: boolean } = {}): z.ZodType<number | null, unknown> {
  return z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
        if (obrigatorio) {
          ctx.addIssue({ code: "custom", message: `Informe ${rotulo}.` });
          return z.NEVER;
        }
        return null;
      }
      const c = typeof v === "number" ? v : reaisParaCentavos(v);
      if (c === null || !Number.isSafeInteger(c)) {
        ctx.addIssue({ code: "custom", message: "Valor inválido. Use o formato 1.234,56." });
        return z.NEVER;
      }
      if (c < 0 || (!permitirZero && c === 0)) {
        ctx.addIssue({ code: "custom", message: permitirZero ? "O valor não pode ser negativo." : "O valor precisa ser maior que zero." });
        return z.NEVER;
      }
      return c;
    });
}

/** Percentual digitado ("8,5") → decimal (0,085), entre 0 e 99,9999%. Vazio → null (se opcional). */
export function zPercentual(o: { obrigatorio?: boolean; rotulo?: string } & { obrigatorio: true }): z.ZodType<number, unknown>;
export function zPercentual(o?: { obrigatorio?: boolean; rotulo?: string }): z.ZodType<number | null, unknown>;
export function zPercentual({ obrigatorio = false, rotulo = "o percentual" }: { obrigatorio?: boolean; rotulo?: string } = {}): z.ZodType<number | null, unknown> {
  return z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
        if (obrigatorio) {
          ctx.addIssue({ code: "custom", message: `Informe ${rotulo}.` });
          return z.NEVER;
        }
        return null;
      }
      const d = typeof v === "number" ? v : percentualParaDecimal(v);
      if (d === null) {
        ctx.addIssue({ code: "custom", message: "Percentual inválido. Ex.: 8 ou 8,5." });
        return z.NEVER;
      }
      if (d < 0 || d >= 1) {
        ctx.addIssue({ code: "custom", message: "Use um percentual entre 0 e 99,99%." });
        return z.NEVER;
      }
      return d;
    });
}

export const zBooleano = z
  .union([z.boolean(), z.string(), z.null()])
  .optional()
  .transform((v) => v === true || v === "on" || v === "true" || v === "1");

/** Primeiro erro de cada campo, para mostrar embaixo do input. */
export function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const issue of erro.issues) {
    const chave = issue.path.join(".");
    if (chave && !campos[chave]) campos[chave] = issue.message;
  }
  return campos;
}

/** Converte FormData em objeto simples (campos repetidos viram o último valor). */
export function formParaObjeto(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

/** Inteiro digitado. Vazio → null (se opcional). */
export function zInteiro(o: { obrigatorio?: boolean; rotulo?: string; minimo?: number } & { obrigatorio: true }): z.ZodType<number, unknown>;
export function zInteiro(o?: { obrigatorio?: boolean; rotulo?: string; minimo?: number }): z.ZodType<number | null, unknown>;
export function zInteiro({ obrigatorio = false, rotulo = "o número", minimo = 0 }: { obrigatorio?: boolean; rotulo?: string; minimo?: number } = {}): z.ZodType<number | null, unknown> {
  return z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) {
        if (obrigatorio) {
          ctx.addIssue({ code: "custom", message: `Informe ${rotulo}.` });
          return z.NEVER;
        }
        return null;
      }
      const n = typeof v === "number" ? v : Number(v.replace(/\./g, "").trim());
      if (!Number.isInteger(n) || n < minimo) {
        ctx.addIssue({ code: "custom", message: minimo > 0 ? `Use um número inteiro a partir de ${minimo}.` : "Use um número inteiro." });
        return z.NEVER;
      }
      return n;
    });
}
