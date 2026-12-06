import {
  BarChart3,
  Boxes,
  CalendarDays,
  Calculator,
  CircleHelp,
  Home,
  type LucideIcon,
  Percent,
  Receipt,
  Settings,
  ShoppingBag,
  Tag,
  Truck,
  Users,
  Vault,
} from "lucide-react";

/** Operação do dia a dia primeiro; administração e configurações depois. */
export type GrupoModulo = "Dia a dia" | "Gestão" | "Configurações";
export const GRUPOS: GrupoModulo[] = ["Dia a dia", "Gestão", "Configurações"];

export interface Modulo {
  href: `/${string}`;
  nome: string;
  grupo: GrupoModulo;
  icone: LucideIcon;
  /** Frase curta mostrada no menu "Mais" do celular. */
  dica: string;
}

export const MODULOS: Modulo[] = [
  { href: "/dashboard", grupo: "Dia a dia", nome: "Início", icone: Home, dica: "Como a loja está indo" },
  { href: "/pdv", grupo: "Dia a dia", nome: "Vendas", icone: ShoppingBag, dica: "Nova venda e pedidos" },
  { href: "/estoque", grupo: "Dia a dia", nome: "Estoque", icone: Boxes, dica: "Tamanhos, cores e quantidades" },
  { href: "/caixa", grupo: "Dia a dia", nome: "Caixa do dia", icone: Vault, dica: "Fechar o caixa e conferir o dinheiro" },
  { href: "/clientes", grupo: "Dia a dia", nome: "Clientes", icone: Users, dica: "Contatos, WhatsApp e compras" },
  { href: "/tarefas", grupo: "Dia a dia", nome: "Agenda", icone: CalendarDays, dica: "Tarefas e compromissos" },
  { href: "/produtos", grupo: "Gestão", nome: "Peças e preços", icone: Tag, dica: "Cadastro e precificação" },
  { href: "/despesas", grupo: "Gestão", nome: "Despesas e contas", icone: Receipt, dica: "Contas a pagar e despesas fixas" },
  { href: "/relatorios", grupo: "Gestão", nome: "Relatórios e DRE", icone: BarChart3, dica: "Resultado financeiro e vendas" },
  { href: "/simuladores", grupo: "Gestão", nome: "Simuladores", icone: Calculator, dica: "Teste preço e desconto" },
  { href: "/fornecedores", grupo: "Gestão", nome: "Fornecedores", icone: Truck, dica: "Quem vende para a loja" },
  { href: "/taxas", grupo: "Configurações", nome: "Taxas e pagamentos", icone: Percent, dica: "Pix, cartões e canais" },
  { href: "/configuracoes", grupo: "Configurações", nome: "Preferências", icone: Settings, dica: "Margem, imposto e categorias" },
];

/** Ajuda fica perto do "Sair" (computador) e dentro de "Mais" (celular). */
export const AJUDA = { href: "/ajuda", nome: "Ajuda", icone: CircleHelp } as const;

/** Barra inferior do celular: Início, Estoque, Vender (destaque), Clientes e Mais. */
export const BARRA_INFERIOR = ["/dashboard", "/estoque", "/pdv", "/clientes"] as const;

export function moduloAtivo(caminho: string, href: string): boolean {
  return caminho === href || caminho.startsWith(`${href}/`);
}
