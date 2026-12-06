import { combinaBusca } from "@/lib/texto";

export interface TopicoAjuda {
  id: string;
  titulo: string;
  /** Uma frase: para que serve. */
  resumo: string;
  passos: string[];
  /** Dicas e cuidados, opcionais. */
  dicas?: string[];
  /** Onde fazer isso no sistema. */
  link: { href: string; rotulo: string };
  /** Palavras que a usuária pode digitar na busca. */
  palavras: string[];
}

/**
 * Central de ajuda: textos curtos, passo a passo, com o caminho exato no sistema.
 * Ordem = ordem em que a dona da loja costuma precisar.
 */
export const TOPICOS_AJUDA: TopicoAjuda[] = [
  {
    id: "primeiros-passos",
    titulo: "Primeiros passos",
    resumo: "O que configurar uma vez para os números ficarem certos.",
    passos: [
      "Em Taxas e pagamentos, confira as formas de pagamento (Pix, débito, crédito) e a taxa que a maquininha cobra em cada uma.",
      "Em Preferências, informe a margem que você quer ganhar e o imposto (se paga Simples, use a alíquota do seu boleto).",
      "Em Despesas e contas, cadastre as despesas fixas do mês: aluguel, internet, contadora, pró-labore.",
      "Cadastre suas peças em Peças e preços (ou importe a planilha em Preferências › Importar planilha).",
      "Dê entrada no estoque das peças que você já tem na loja.",
      "Pronto: já pode registrar a primeira venda em Vendas.",
    ],
    dicas: ["Não precisa fazer tudo hoje. Comece pelas taxas e pelas peças que mais vende."],
    link: { href: "/taxas", rotulo: "Abrir Taxas e pagamentos" },
    palavras: ["começar", "configurar", "inicio", "tutorial", "onboarding"],
  },
  {
    id: "cadastrar-peca",
    titulo: "Cadastrar peça",
    resumo: "Peça nova com custo, preço, tamanhos, cores e fotos.",
    passos: [
      "Abra Peças e preços e toque em Nova peça.",
      "Preencha o nome e o custo (quanto você pagou ao fornecedor).",
      "O sistema mostra o preço sugerido pela sua margem. Use o sugerido ou digite o seu.",
      "Em Tamanhos e cores, adicione cada variação e a quantidade que chegou.",
      "Se quiser, tire ou escolha fotos.",
      "Toque em Salvar peça.",
    ],
    dicas: [
      "O preço que você digita nunca é trocado sozinho. Quando custo ou taxa mudam, o sistema só sugere.",
      "Na ficha da peça, Divulgar abre o WhatsApp (ou o menu de compartilhar do celular, com a foto) com nome, preço e tamanhos disponíveis.",
    ],
    link: { href: "/produtos/novo", rotulo: "Cadastrar uma peça" },
    palavras: ["produto", "roupa", "foto", "tamanho", "cor", "variante", "custo", "divulgar", "compartilhar"],
  },
  {
    id: "adicionar-estoque",
    titulo: "Adicionar estoque",
    resumo: "Registrar peças que chegaram (reposição).",
    passos: [
      "Abra Estoque e toque em Registrar entrada.",
      "Escolha a peça e o tamanho/cor.",
      "Digite a quantidade que chegou e, se mudou, o custo novo.",
      "Confirme. O estoque soma na hora e fica no histórico de movimentações.",
    ],
    dicas: [
      "Se a contagem física não bate, use Contar no Estoque para acertar sem apagar o histórico.",
      "Lista de compras (no Estoque) sugere quanto repor de cada tamanho pelo que saiu nos últimos 30 dias, e manda a lista no WhatsApp do fornecedor.",
      "Etiquetas (no Estoque ou na peça) imprime etiquetas com preço e código de barras do SKU, que o leitor do caixa reconhece na venda.",
    ],
    link: { href: "/estoque?entrada=1", rotulo: "Registrar entrada" },
    palavras: ["entrada", "reposição", "chegou", "fornecedor", "contagem", "ajuste", "quantidade", "lista de compras", "etiqueta", "código de barras", "leitor"],
  },
  {
    id: "registrar-venda",
    titulo: "Registrar venda",
    resumo: "Venda no balcão, no Instagram ou no WhatsApp.",
    passos: [
      "Toque em Vender (botão do meio no celular) ou em Vendas › Nova venda.",
      "Busque a peça pelo nome e escolha tamanho e cor. Ela vai para o carrinho.",
      "Se quiser, escolha a cliente e o canal (loja, Instagram, WhatsApp).",
      "Dê desconto se precisar. O sistema avisa se a venda ficar no prejuízo.",
      "Escolha a forma de pagamento. Para dividir (parte no Pix, parte no cartão), toque em Dividir o pagamento em outra forma.",
      "Toque em Confirmar venda. O estoque baixa sozinho.",
    ],
    dicas: [
      "Se a internet cair ou você sair da tela, o carrinho fica guardado.",
      "Errou? Abra o pedido em Vendas feitas e use Cancelar pedido. O estoque volta.",
    ],
    link: { href: "/pdv", rotulo: "Fazer uma venda" },
    palavras: ["vender", "pdv", "carrinho", "pix", "cartão", "parcelado", "desconto", "pedido", "dividir", "cancelar"],
  },
  {
    id: "cadastrar-clientes",
    titulo: "Cadastrar clientes",
    resumo: "Contato, aniversário, tamanhos e preferências.",
    passos: [
      "Abra Clientes e toque em Nova cliente (ou cadastre durante a venda).",
      "Nome e WhatsApp já bastam. Aniversário, tamanhos e preferências ajudam a vender mais.",
      "Toque no nome da cliente para ver a ficha: compras, quanto já gastou e mensagens prontas.",
    ],
    dicas: ["Aniversários aparecem sozinhos na Agenda e no Início, sem cadastrar duas vezes."],
    link: { href: "/clientes?nova=1", rotulo: "Cadastrar cliente" },
    palavras: ["cliente", "whatsapp", "aniversário", "contato", "ficha", "mensagem"],
  },
  {
    id: "calcular-precos",
    titulo: "Calcular preços",
    resumo: "Como o preço sugerido é calculado e como testar outros.",
    passos: [
      "O preço sugerido soma: custo da peça + parte das despesas fixas + taxa de pagamento + imposto + sua margem.",
      "Na ficha da peça, o quadro de preço mostra quanto sobra em reais em cada venda.",
      "Em Simuladores, teste preço por margem, desconto máximo sem prejuízo e aumento de custo.",
      "Se vários preços ficaram desatualizados, use Reajustar em lote em Peças e preços: você revisa antes de aplicar.",
    ],
    dicas: ["Simulador nunca grava nada. Só muda o preço quando você confirma."],
    link: { href: "/simuladores", rotulo: "Abrir Simuladores" },
    palavras: ["preço", "margem", "markup", "sugerido", "simulador", "reajuste", "lucro"],
  },
  {
    id: "registrar-despesas",
    titulo: "Registrar despesas",
    resumo: "Despesas fixas, contas do mês e gastos avulsos.",
    passos: [
      "Abra Despesas e contas.",
      "Para algo que se repete todo mês (aluguel, internet), toque em Nova despesa e informe o dia em que vence.",
      "No começo do mês, toque em Lançar despesas do mês: as contas aparecem com o vencimento.",
      "Para um gasto que aconteceu uma vez, use Conta avulsa.",
      "Quando pagar, marque a conta como paga.",
    ],
    dicas: ["Contas vencidas ou que vencem em breve aparecem como alerta no Início."],
    link: { href: "/despesas", rotulo: "Abrir Despesas e contas" },
    palavras: ["despesa", "conta", "boleto", "aluguel", "vencimento", "pagar", "gasto"],
  },
  {
    id: "trocas",
    titulo: "Realizar trocas e devoluções",
    resumo: "Troca por outra peça, dinheiro de volta ou vale.",
    passos: [
      "Abra Vendas › Vendas feitas e toque no pedido.",
      "Toque em Troca ou devolução e escolha quais peças voltaram.",
      "Se a peça veio com defeito, marque: ela não volta para o estoque.",
      "Escolha: trocar por outra peça, devolver o dinheiro ou deixar um vale.",
      "Na troca, o sistema já abre uma venda nova com o crédito aplicado.",
    ],
    dicas: ["A devolução sai do faturamento do dia em que aconteceu. A venda original fica no histórico."],
    link: { href: "/pdv/pedidos", rotulo: "Ver vendas feitas" },
    palavras: ["troca", "devolução", "vale", "crédito", "reembolso", "estorno", "defeito"],
  },
  {
    id: "dashboard",
    titulo: "Interpretar o Início (dashboard)",
    resumo: "O que cada número quer dizer.",
    passos: [
      "Faturamento: tudo o que entrou de vendas no período, já descontadas as devoluções.",
      "Resultado: o que sobra depois de pagar as peças, as taxas, os impostos e as despesas do mês.",
      "Ticket médio: quanto cada venda vale, em média.",
      "Quanto sobra das vendas (margem de contribuição): o que fica de cada venda para pagar as despesas fixas.",
      "Ponto de equilíbrio: quanto precisa vender no mês para não ter prejuízo.",
      "Realizado vem das vendas registradas. Estimado vem do cadastro (custos e preços). Projetado é o ritmo atual levado até o fim do mês.",
    ],
    dicas: ["Toque no ? ao lado de cada número para ver a conta.", "Em Peças paradas aparece até quanto de desconto dá para dar sem ter prejuízo."],
    link: { href: "/dashboard", rotulo: "Abrir o Início" },
    palavras: ["dashboard", "painel", "faturamento", "ticket", "meta", "equilíbrio", "resultado", "projeção"],
  },
  {
    id: "dre",
    titulo: "Entender a DRE",
    resumo: "O resultado do mês, de cima para baixo.",
    passos: [
      "Quanto entrou: vendas menos descontos e devoluções.",
      "Menos impostos e taxas de cartão e canal.",
      "Menos quanto custaram as peças vendidas.",
      "O que sobra é a margem de contribuição.",
      "Menos quanto a loja gastou com despesas do mês (por categoria).",
      "Quanto sobrou: o resultado do mês, lucro ou prejuízo.",
    ],
    dicas: [
      "A DRE é por competência: a venda conta no dia em que aconteceu, mesmo que o dinheiro do cartão caia depois.",
      "Toque numa linha para ver os detalhes e o caminho até os lançamentos.",
    ],
    link: { href: "/relatorios?aba=dre", rotulo: "Abrir a DRE" },
    palavras: ["dre", "resultado", "lucro", "prejuízo", "competência", "caixa", "relatório"],
  },
  {
    id: "fechar-caixa",
    titulo: "Fechar o caixa",
    resumo: "Conferir o dinheiro da gaveta no fim do dia.",
    passos: [
      "Abra Caixa do dia.",
      "Veja quanto entrou em cada forma de pagamento.",
      "Informe o troco inicial e as retiradas do dia.",
      "Conte o dinheiro da gaveta e digite o valor.",
      "O sistema mostra a diferença. Toque em Fechar o caixa.",
    ],
    dicas: ["Pode fechar de novo se lembrar de algo: o fechamento é atualizado, não duplicado."],
    link: { href: "/caixa", rotulo: "Abrir Caixa do dia" },
    palavras: ["caixa", "fechamento", "gaveta", "dinheiro", "troco", "sangria", "retirada", "diferença"],
  },
  {
    id: "taxas",
    titulo: "Configurar taxas",
    resumo: "Taxas da maquininha e dos canais de venda.",
    passos: [
      "Abra Taxas e pagamentos.",
      "Em Formas de pagamento, ajuste a porcentagem de cada uma (ex.: crédito 3x = 4,99%) e a taxa fixa, se houver.",
      "Em Canais de venda, informe a comissão de cada canal (ex.: marketplace).",
      "Salve. Vendas novas usam a taxa nova; vendas antigas guardam a taxa do dia.",
    ],
    link: { href: "/taxas", rotulo: "Abrir Taxas e pagamentos" },
    palavras: ["taxa", "maquininha", "cartão", "crédito", "débito", "pix", "canal", "comissão"],
  },
  {
    id: "calendario",
    titulo: "Utilizar a agenda",
    resumo: "Tarefas, campanhas, posts e vencimentos num lugar só.",
    passos: [
      "Abra Agenda e toque em Nova tarefa (ou toque num dia).",
      "Escolha a data, a prioridade e uma categoria (ex.: Instagram, Compras, Financeiro).",
      "Veja por mês, por semana ou em lista. Arraste uma tarefa para outro dia no computador.",
      "Vencimentos de contas, aniversários de clientes e a meta do mês entram sozinhos.",
      "Marque a caixinha quando terminar.",
    ],
    dicas: ["Para algo que se repete (post toda segunda), escolha a repetição na tarefa."],
    link: { href: "/tarefas", rotulo: "Abrir a Agenda" },
    palavras: ["agenda", "calendário", "tarefa", "post", "stories", "reels", "campanha", "lançamento", "planner"],
  },
];

export function buscarAjuda(termo: string, topicos: readonly TopicoAjuda[] = TOPICOS_AJUDA): TopicoAjuda[] {
  if (!termo.trim()) return [...topicos];
  return topicos.filter((t) => combinaBusca(termo, [t.titulo, t.resumo, ...t.passos, ...(t.dicas ?? []), ...t.palavras]));
}

/** Ajuda contextual: qual tópico abrir a partir de uma tela. */
const POR_TELA: Record<string, string> = {
  "/dashboard": "dashboard",
  "/pdv": "registrar-venda",
  "/estoque": "adicionar-estoque",
  "/caixa": "fechar-caixa",
  "/clientes": "cadastrar-clientes",
  "/tarefas": "calendario",
  "/produtos": "cadastrar-peca",
  "/despesas": "registrar-despesas",
  "/relatorios": "dre",
  "/simuladores": "calcular-precos",
  "/taxas": "taxas",
  "/configuracoes": "primeiros-passos",
};

export function topicoDaTela(caminho: string): string | null {
  const base = Object.keys(POR_TELA)
    .filter((k) => caminho === k || caminho.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length)[0];
  if (caminho.startsWith("/pdv/pedidos/")) return "trocas";
  return base ? POR_TELA[base]! : null;
}
