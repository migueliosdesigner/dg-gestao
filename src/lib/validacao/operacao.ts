import { z } from "zod";
import { zBooleano, zIdOpcional, zInteiro, zMoeda, zTextoObrigatorio, zTextoOpcional } from "./campos";

export const esquemaCliente = z.object({
  id: zIdOpcional,
  nome: zTextoObrigatorio("o nome", 120),
  telefone: zTextoOpcional(30),
  email: zTextoOpcional(120).pipe(z.email("E-mail inválido.").nullable()),
  instagram: zTextoOpcional(60).transform((v) => (v ? v.replace(/^@/, "") : null)),
  documento: zTextoOpcional(20),
  endereco: zTextoOpcional(200),
  cidade: zTextoOpcional(80),
  uf: zTextoOpcional(2)
    .transform((v) => (v ? v.toUpperCase() : null))
    .pipe(z.string().regex(/^[A-Z]{2}$/, "Use a sigla com 2 letras (ex.: MG).").nullable()),
  data_nascimento: zTextoOpcional(10).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.").nullable()),
  ativo: zBooleano,
  observacoes: zTextoOpcional(),
  tamanhos: zTextoOpcional(60),
  preferencias: zTextoOpcional(300),
  aceita_mensagens: zBooleano,
});
export type DadosCliente = z.output<typeof esquemaCliente>;

export const PRIORIDADES = [
  { valor: "baixa", rotulo: "Baixa" },
  { valor: "media", rotulo: "Média" },
  { valor: "alta", rotulo: "Alta" },
] as const;
export const STATUS_TAREFA = [
  { valor: "a_fazer", rotulo: "A fazer" },
  { valor: "fazendo", rotulo: "Fazendo" },
  { valor: "feito", rotulo: "Feito" },
] as const;
export const RECORRENCIAS = [
  { valor: "", rotulo: "Não repete" },
  { valor: "diaria", rotulo: "Todo dia" },
  { valor: "semanal", rotulo: "Toda semana" },
  { valor: "mensal", rotulo: "Todo mês" },
] as const;

const zDia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data.");
const zHora = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null))
  .pipe(z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida.").nullable());

export const esquemaTarefa = z
  .object({
    id: zIdOpcional,
    titulo: zTextoObrigatorio("o título", 120),
    descricao: zTextoOpcional(1000),
    categoria_id: zIdOpcional,
    dia: zDia,
    hora_inicio: zHora,
    hora_fim: zHora,
    prioridade: z.enum(["baixa", "media", "alta"]).default("media"),
    status: z.enum(["a_fazer", "fazendo", "feito"]).default("a_fazer"),
    recorrencia: z
      .enum(["", "diaria", "semanal", "mensal"])
      .optional()
      .transform((v) => (v ? v : null)),
    origem: zTextoOpcional(40),
    origem_id: zIdOpcional,
  })
  .refine((t) => !t.hora_fim || (t.hora_inicio !== null && t.hora_fim >= t.hora_inicio), { path: ["hora_fim"], message: "O fim precisa ser depois do início." });
export type DadosTarefa = z.output<typeof esquemaTarefa>;

/** Converte dia + hora (fuso de São Paulo, −03:00) nos campos inicio/fim/dia_inteiro da tabela. */
export function tarefaParaLinha(t: DadosTarefa) {
  const dia_inteiro = !t.hora_inicio;
  const inicio = dia_inteiro ? `${t.dia}T12:00:00-03:00` : `${t.dia}T${t.hora_inicio}:00-03:00`;
  const fim = !dia_inteiro && t.hora_fim ? `${t.dia}T${t.hora_fim}:00-03:00` : null;
  return {
    titulo: t.titulo,
    descricao: t.descricao,
    categoria_id: t.categoria_id,
    inicio,
    fim,
    dia_inteiro,
    prioridade: t.prioridade,
    status: t.status,
    recorrencia: t.recorrencia,
    origem: t.origem,
    origem_id: t.origem_id,
  };
}

export const esquemaEntrada = z.object({
  documento: zTextoOpcional(80),
  observacao: zTextoOpcional(300),
  atualizar_custo: z.boolean().default(false),
  itens: z
    .array(
      z.object({
        variante_id: z.uuid("Escolha a peça."),
        quantidade: z.number().int("Use números inteiros.").positive("A quantidade precisa ser maior que zero.").max(100000),
        custo_unitario_centavos: z.number().int().nonnegative().nullable(),
      }),
    )
    .min(1, "Adicione pelo menos uma peça."),
});

export const esquemaAjuste = z.object({
  variante_id: z.uuid(),
  saldo_contado: z.number().int("Use números inteiros.").min(0, "A contagem precisa ser zero ou mais.").max(100000),
  observacao: zTextoOpcional(300),
});

export const esquemaVenda = z
  .object({
    /** Gerada no navegador para cada venda: repetir o envio não grava duas vezes. */
    chave: z.uuid("Venda sem identificação: recarregue a página."),
    /** Forma única (fluxo antigo). Com `pagamentos`, fica a forma principal só para o caso de o banco não ter a 0010. */
    forma_pagamento_id: z.uuid("Escolha a forma de pagamento.").nullable().default(null),
    pagamentos: z
      .array(
        z.union([
          z.object({ forma_pagamento_id: z.uuid(), valor_centavos: z.number().int().positive(), parcelas: z.number().int().min(1).max(24).default(1) }),
          z.object({ devolucao_id: z.uuid(), valor_centavos: z.number().int().positive(), parcelas: z.literal(1).default(1) }),
        ]),
      )
      .max(6, "No máximo 6 partes no pagamento.")
      .optional(),
    canal_id: z.uuid().nullable().default(null),
    cliente_id: z.uuid().nullable().default(null),
    desconto_pedido_centavos: z.number().int().nonnegative("O desconto não pode ser negativo.").default(0),
    permitir_estoque_negativo: z.boolean().default(false),
    observacoes: zTextoOpcional(500),
    itens: z
      .array(
        z
          .object({
            variante_id: z.uuid(),
            quantidade: z.number().int("Use números inteiros.").positive("A quantidade precisa ser maior que zero.").max(10000),
            preco_unitario_centavos: z.number().int().nonnegative("O preço não pode ser negativo."),
            desconto_centavos: z.number().int().nonnegative("O desconto não pode ser negativo.").default(0),
          })
          .refine((i) => i.desconto_centavos <= i.quantidade * i.preco_unitario_centavos, { message: "O desconto de uma peça é maior que o valor dela.", path: ["desconto_centavos"] }),
      )
      .min(1, "O carrinho está vazio."),
  })
  .refine((v) => v.desconto_pedido_centavos <= v.itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos - i.desconto_centavos, 0), {
    message: "O desconto do pedido é maior que o total.",
    path: ["desconto_pedido_centavos"],
  })
  .refine((v) => v.forma_pagamento_id || v.pagamentos?.length, { message: "Escolha a forma de pagamento.", path: ["forma_pagamento_id"] })
  .refine(
    (v) => !v.pagamentos?.length || v.pagamentos.reduce((t, p) => t + p.valor_centavos, 0) === v.itens.reduce((t, i) => t + i.quantidade * i.preco_unitario_centavos - i.desconto_centavos, 0) - v.desconto_pedido_centavos,
    { message: "As partes do pagamento não fecham com o total da venda.", path: ["pagamentos"] },
  );
export type DadosVenda = z.output<typeof esquemaVenda>;

/** Meta do mês: mês "AAAA-MM", faturamento em reais (obrigatório, > 0) e peças (opcional). */
export const esquemaMeta = z.object({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido."),
  faturamento_centavos: zMoeda({ obrigatorio: true, rotulo: "a meta de faturamento", permitirZero: false }),
  pecas: zInteiro({ rotulo: "a meta de peças" }),
  observacoes: zTextoOpcional(300),
});

/** Troca ou devolução de peças de um pedido concluído. */
export const esquemaDevolucao = z
  .object({
    chave: z.uuid(),
    pedido_id: z.uuid(),
    tipo: z.enum(["devolucao", "troca"]),
    destino: z.enum(["reembolso", "vale"]),
    forma_pagamento_id: z.uuid().nullable().default(null),
    motivo: zTextoOpcional(300),
    itens: z
      .array(z.object({ pedido_item_id: z.uuid(), quantidade: z.number().int().positive().max(10000), voltou_estoque: z.boolean().default(true) }))
      .min(1, "Escolha ao menos uma peça."),
  })
  .refine((d) => d.destino === "vale" || d.forma_pagamento_id, { message: "Escolha como o dinheiro volta para a cliente.", path: ["forma_pagamento_id"] });
