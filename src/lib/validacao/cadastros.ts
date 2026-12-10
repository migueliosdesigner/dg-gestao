import { z } from "zod";
import { zBooleano, zIdOpcional, zInteiro, zMoeda, zPercentual, zTextoObrigatorio, zTextoOpcional } from "./campos";

export const PERIODICIDADES = [
  { valor: "mensal", rotulo: "Mensal" },
  { valor: "semanal", rotulo: "Semanal" },
  { valor: "trimestral", rotulo: "Trimestral" },
  { valor: "anual", rotulo: "Anual" },
  { valor: "unica", rotulo: "Única (fora do rateio)" },
] as const;

// ---------------------------------------------------------------
// Configurações da loja
// ---------------------------------------------------------------
export const esquemaConfiguracoes = z
  .object({
    nome_loja: zTextoObrigatorio("o nome da loja", 120),
    faturamento_referencia_centavos: zMoeda({ rotulo: "o faturamento de referência" }).transform((v) => v ?? 0),
    metodo_rateio: z.enum(["percentual", "valor_por_peca"], { error: "Escolha o método de rateio." }),
    pecas_previstas_mes: zInteiro({ minimo: 1 }),
    valor_fixo_por_peca_centavos: zMoeda(),
    margem_padrao: zPercentual({ obrigatorio: true, rotulo: "a margem padrão" }),
    tolerancia_margem: zPercentual({ obrigatorio: true, rotulo: "a tolerância" }),
    aliquota_imposto_venda: zPercentual({ rotulo: "o imposto" }).transform((v) => v ?? 0),
  })
  .superRefine((c, ctx) => {
    if (c.metodo_rateio === "valor_por_peca" && c.pecas_previstas_mes === null && c.valor_fixo_por_peca_centavos === null) {
      ctx.addIssue({
        code: "custom",
        path: ["pecas_previstas_mes"],
        message: "Informe as peças previstas por mês ou digite o valor por peça.",
      });
    }
  });
export type DadosConfiguracoes = z.output<typeof esquemaConfiguracoes>;

// ---------------------------------------------------------------
// Despesas
// ---------------------------------------------------------------
export const esquemaDespesa = z.object({
  id: zIdOpcional,
  descricao: zTextoObrigatorio("a descrição", 120),
  categoria_id: zIdOpcional,
  valor_centavos: zMoeda({ obrigatorio: true, rotulo: "o valor" }),
  periodicidade: z.enum(["mensal", "semanal", "trimestral", "anual", "unica"], { error: "Escolha a periodicidade." }),
  tipo: z.enum(["fixa", "variavel"]).default("fixa"),
  ativa: zBooleano,
  observacoes: zTextoOpcional(),
  /** Desde quando a despesa existe (recorrente) ou o dia dela (única). Vazio: hoje. */
  data_referencia: zTextoOpcional(10).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.").nullable()),
  dia_vencimento: zInteiro({ rotulo: "o dia do vencimento", minimo: 1 }).pipe(z.number().max(31, "Use um dia de 1 a 31.").nullable()),
});
export type DadosDespesa = z.output<typeof esquemaDespesa>;

// ---------------------------------------------------------------
// Formas de pagamento e canais
// ---------------------------------------------------------------
export const esquemaFormaPagamento = z.object({
  id: zIdOpcional,
  nome: zTextoObrigatorio("o nome", 60),
  taxa_percentual: zPercentual({ obrigatorio: true, rotulo: "a taxa (use 0 se não houver)" }),
  taxa_fixa_centavos: zMoeda().transform((v) => v ?? 0),
  padrao_precificacao: zBooleano,
  ativa: zBooleano,
});
export type DadosFormaPagamento = z.output<typeof esquemaFormaPagamento>;

export const esquemaCanal = z.object({
  id: zIdOpcional,
  nome: zTextoObrigatorio("o nome", 60),
  taxa_percentual: zPercentual({ obrigatorio: true, rotulo: "a taxa (use 0 se não houver)" }),
  comissao_percentual: zPercentual({ obrigatorio: true, rotulo: "a comissão (use 0 se não houver)" }),
  padrao_precificacao: zBooleano,
  ativo: zBooleano,
});
export type DadosCanal = z.output<typeof esquemaCanal>;

// ---------------------------------------------------------------
// Fornecedores e categorias
// ---------------------------------------------------------------
export const esquemaFornecedor = z.object({
  id: zIdOpcional,
  nome: zTextoObrigatorio("o nome", 120),
  nome_fantasia: zTextoOpcional(120),
  documento: zTextoOpcional(20),
  contato: zTextoOpcional(80),
  telefone: zTextoOpcional(30),
  email: zTextoOpcional(120).pipe(z.email("E-mail inválido.").nullable()),
  cidade: zTextoOpcional(80),
  uf: zTextoOpcional(2)
    .transform((v) => (v ? v.toUpperCase() : null))
    .pipe(z.string().regex(/^[A-Z]{2}$/, "Use a sigla com 2 letras (ex.: MG).").nullable()),
  prazo_pagamento_dias: zInteiro(),
  ativo: zBooleano,
  observacoes: zTextoOpcional(),
});
export type DadosFornecedor = z.output<typeof esquemaFornecedor>;

export const esquemaCategoria = z.object({
  id: zIdOpcional,
  tipo: z.enum(["produto", "despesa", "tarefa"]),
  nome: zTextoObrigatorio("o nome", 60),
  cor: z
    .string()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .pipe(z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.").nullable()),
});
export type DadosCategoria = z.output<typeof esquemaCategoria>;

// ---------------------------------------------------------------
// Produtos e variantes
// ---------------------------------------------------------------
export const esquemaVariante = z.object({
  id: zIdOpcional,
  sku: zTextoObrigatorio("o código (SKU) da variante", 60),
  tamanho: zTextoOpcional(30),
  cor: zTextoOpcional(40),
  estoque_minimo: zInteiro().transform((v) => v ?? 0),
  ativo: zBooleano.default(true),
  /** Peças que entram no estoque ao salvar (só variantes novas). */
  quantidade_inicial: zInteiro().transform((v) => v ?? 0),
});

export const esquemaProduto = z
  .object({
    id: zIdOpcional,
    sku: zTextoObrigatorio("o código (SKU)", 60),
    nome: zTextoObrigatorio("o nome da peça", 120),
    categoria_id: zIdOpcional,
    fornecedor_id: zIdOpcional,
    colecao: zTextoOpcional(80),
    imagem_url: zTextoOpcional(500),
    /** Lista completa de fotos (caminhos no Storage), a primeira é a principal. Ausente = não mexe. */
    fotos: z.array(z.string().min(1).max(500)).max(8, "Até 8 fotos por peça.").optional(),
    custo_aquisicao_centavos: zMoeda({ rotulo: "o custo de compra" }),
    frete_rateado_centavos: zMoeda().transform((v) => v ?? 0),
    embalagem_centavos: zMoeda().transform((v) => v ?? 0),
    outros_custos_centavos: zMoeda().transform((v) => v ?? 0),
    margem_desejada: zPercentual(),
    preco_praticado_centavos: zMoeda({ permitirZero: false, rotulo: "o preço" }),
    ativo: zBooleano,
    observacoes: zTextoOpcional(),
    variantes: z.array(esquemaVariante).min(1, "Adicione pelo menos um tamanho/cor."),
  })
  .superRefine((p, ctx) => {
    const vistos = new Map<string, number>();
    p.variantes.forEach((v, i) => {
      const k = v.sku.toUpperCase();
      if (vistos.has(k)) ctx.addIssue({ code: "custom", path: ["variantes", i, "sku"], message: "Código repetido nesta lista." });
      vistos.set(k, i);
    });
  });
export type DadosProduto = z.output<typeof esquemaProduto>;
export type EntradaProduto = z.input<typeof esquemaProduto>;

/** Edição rápida na tabela: só preço praticado. */
export const esquemaPrecoRapido = z.object({
  id: z.uuid(),
  preco_praticado_centavos: zMoeda({ obrigatorio: true, permitirZero: false, rotulo: "o preço" }),
  preco_esperado_centavos: z.number().int().nullable(),
});

/** Conta a pagar avulsa ou ajuste de uma conta gerada (ex.: a conta de luz veio diferente). */
/** Pagamento de conta (migration 0012). A data no futuro e o valor acima do que falta são conferidos também no banco. */
export const esquemaPagamentoConta = z.object({
  chave: z.uuid("Abra o pagamento de novo."),
  conta_id: z.uuid("Conta inválida."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data do pagamento."),
  valor_centavos: zMoeda({ obrigatorio: true, rotulo: "o valor pago", permitirZero: false }),
  forma: z.enum(["pix", "boleto", "dinheiro", "debito", "credito", "transferencia", "outro"], "Escolha a forma de pagamento."),
  observacao: zTextoOpcional(300),
});

export const esquemaConta = z.object({
  id: zIdOpcional,
  descricao: zTextoObrigatorio("a descrição", 120),
  valor_centavos: zMoeda({ obrigatorio: true, rotulo: "o valor" }),
  vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha o vencimento."),
  categoria_id: zIdOpcional,
  observacoes: zTextoOpcional(300),
});
