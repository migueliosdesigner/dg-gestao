import {
  BarChart3,
  Boxes,
  CalendarDays,
  Calculator,
  LayoutDashboard,
  type LucideIcon,
  Percent,
  Receipt,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
} from "lucide-react";

export type GrupoModulo = "Operação" | "Precificação e custos" | "Análise" | "Sistema";
export const GRUPOS: GrupoModulo[] = ["Operação", "Precificação e custos", "Análise", "Sistema"];

export interface Modulo {
  href: `/${string}`;
  nome: string;
  grupo: GrupoModulo;
  icone: LucideIcon;
  /** Fase do ROADMAP em que o módulo é entregue. */
  fase: number;
  /** O que o módulo vai fazer (mostrado no estado vazio). */
  descricao: string;
  /** O que a usuária vai poder fazer, em tópicos. */
  recursos: string[];
}

export const MODULOS: Modulo[] = [
  {
    href: "/dashboard",
    grupo: "Operação",
    nome: "Dashboard",
    icone: LayoutDashboard,
    fase: 4,
    descricao: "Indicadores da loja calculados a partir das suas vendas e cadastros reais.",
    recursos: [
      "Faturamento, margem e lucro: estimado (cadastro) e realizado (vendas) lado a lado",
      "Explicação de cada métrica: o que é, como é calculada e como melhorar",
      "Produtos mais e menos rentáveis, despesas por categoria e alertas de reajuste",
    ],
  },
  {
    href: "/produtos",
    grupo: "Precificação e custos",
    nome: "Produtos",
    icone: Tag,
    fase: 2,
    descricao: "Cadastro das peças com precificação ao vivo enquanto você digita.",
    recursos: [
      "Custos, margem desejada e preço praticado por peça, com tamanhos e cores",
      "Preço sugerido, preço mínimo e status de rentabilidade calculados na hora",
      "Reajuste em lote com relatório de impacto: nenhum preço muda sem sua aprovação",
    ],
  },
  {
    href: "/despesas",
    grupo: "Precificação e custos",
    nome: "Despesas",
    icone: Receipt,
    fase: 2,
    descricao: "Despesas fixas da loja, convertidas para o mês e rateadas no preço.",
    recursos: [
      "Aluguel, salários, sistemas e outras despesas, com categoria e periodicidade",
      "Rateio automático no preço das peças (percentual ou valor por peça)",
    ],
  },
  {
    href: "/taxas",
    grupo: "Precificação e custos",
    nome: "Taxas e canais",
    icone: Percent,
    fase: 2,
    descricao: "Impostos, formas de pagamento e canais de venda com suas taxas.",
    recursos: [
      "PIX, débito, crédito à vista e parcelado, cada um com sua taxa",
      "Loja física, WhatsApp, Instagram e marketplace, com taxa e comissão",
      "Aviso quando a mesma taxa estiver cadastrada em dois lugares",
    ],
  },
  {
    href: "/fornecedores",
    grupo: "Precificação e custos",
    nome: "Fornecedores",
    icone: Truck,
    fase: 2,
    descricao: "Cadastro de fornecedores, usado nos produtos e nos filtros.",
    recursos: ["Contato, prazo de pagamento e observações"],
  },
  {
    href: "/estoque",
    grupo: "Operação",
    nome: "Estoque",
    icone: Boxes,
    fase: 3,
    descricao: "Saldo de cada tamanho e cor, com entradas, ajustes e alerta de mínimo.",
    recursos: ["Saldo por variante calculado pelas movimentações", "Alerta quando uma peça chega ao estoque mínimo"],
  },
  {
    href: "/pdv",
    grupo: "Operação",
    nome: "PDV e pedidos",
    icone: ShoppingBag,
    fase: 3,
    descricao: "Registro de vendas rápido, que funciona bem no celular.",
    recursos: [
      "Busca da peça, carrinho, desconto, forma de pagamento e canal",
      "Baixa de estoque automática e margem real de cada venda",
      "Histórico de pedidos e cancelamento com estorno de estoque",
    ],
  },
  {
    href: "/clientes",
    grupo: "Operação",
    nome: "Clientes",
    icone: Users,
    fase: 3,
    descricao: "Cadastro de clientes, usado no PDV e no histórico de compras.",
    recursos: ["Contato, Instagram, aniversário e histórico de pedidos"],
  },
  {
    href: "/tarefas",
    grupo: "Operação",
    nome: "Tarefas",
    icone: CalendarDays,
    fase: 3,
    descricao: "Calendário colorido de compras, financeiro, marketing e atendimento.",
    recursos: [
      "Visões de mês, semana e lista, com arrastar para mudar a data",
      "Alertas do sistema viram tarefa com um clique",
    ],
  },
  {
    href: "/simuladores",
    grupo: "Análise",
    nome: "Simuladores",
    icone: Calculator,
    fase: 4,
    descricao: "Teste descontos, aumentos de custo e mudanças de taxa antes de decidir.",
    recursos: ["Desconto, preço mínimo, custo máximo, ponto de equilíbrio e comparação de cenários", "Nada é gravado sem você confirmar"],
  },
  {
    href: "/relatorios",
    grupo: "Análise",
    nome: "Relatórios",
    icone: BarChart3,
    fase: 4,
    descricao: "Curva ABC, DRE gerencial e giro de estoque.",
    recursos: ["Exportação em Excel no formato da sua planilha atual e em CSV"],
  },
  {
    href: "/configuracoes",
    grupo: "Sistema",
    nome: "Configurações",
    icone: Settings,
    fase: 2,
    descricao: "Parâmetros da loja usados em todos os cálculos.",
    recursos: [
      "Faturamento de referência, margem padrão, tolerância e alíquota de imposto",
      "Método de rateio das despesas fixas",
      "Importação da planilha Excel atual",
    ],
  },
];
