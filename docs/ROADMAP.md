# Roadmap

Cada fase termina com testes, lint e typecheck passando e `PROGRESSO.md` atualizado.

## Fase 1: Fundação e motor financeiro
- Next.js + TypeScript + Tailwind; tokens de design DG (claro/escuro); sidebar e layout.
- Supabase: aplicar migration, gerar tipos, clientes server/browser.
- Login exclusivo (sem cadastro), middleware protegendo todas as rotas.
- `src/lib/financeiro`: todas as fórmulas de `FORMULAS.md` em centavos, status de rentabilidade, conversão de periodicidade; testes com o exemplo de referência e casos de borda (denominador ≤ 0, dados faltando, dupla contagem).
- Utilitários de formato BRL/percentual/data.

## Fase 2: Custos e precificação ✓ (entregue em 2026-12-05; ver PROGRESSO.md)
- Configurações da loja (faturamento de referência, rateio, margem padrão, imposto).
- CRUD de despesas, formas de pagamento e canais, com categorias.
- Produtos e variantes: cadastro, imagem (Supabase Storage), precificação ao vivo enquanto digita, editável vs calculado.
- Tabela de produtos: busca, filtros (status, categoria, fornecedor, custo, margem), ordenação, seleção múltipla, edição rápida.
- Precificação em lote e motor de recálculo com relatório de impacto e aprovação.
- Histórico de preços; importação da planilha Excel atual.

## Fase 3: Operação do dia a dia ✓ (entregue em 2026-12-05; ver PROGRESSO.md)
- Estoque: saldos por variante, entradas, ajustes, alerta de mínimo.
- PDV: busca rápida, carrinho, desconto, forma de pagamento, canal, cliente opcional, resumo com CMV e margem; grava via `registrar_venda`. Funciona bem no celular.
- Histórico de pedidos e cancelamento (estorno de estoque).
- Calendário de tarefas: mês/semana/lista, cores por categoria, arrastar, recorrência, criar tarefa a partir de alertas.
- Extra: Clientes e exportação da planilha atualizada.

## Fase 4: Dashboard, simuladores e relatórios ✓ (entregue em 2026-12-05, menos 4.5; ver PROGRESSO.md)
Tudo calculado de dados reais, com selo Estimado (cadastro) ou Realizado (vendas). Motor puro em `src/lib/financeiro` e `src/lib/relatorios`, testado com valores à mão antes da tela.

**4.1 Banco**
- Tabela `metas` (mês, meta de faturamento, meta de peças) com RLS.
- ~~Views de apoio~~: decidido calcular no motor puro (`src/lib/relatorios/`) lendo os snapshots em páginas de 1.000 linhas; mais fácil de testar e sem SQL duplicado.

**4.2 Dashboard (`/dashboard`)**
- Indicadores do mês: faturamento, margem de contribuição e resultado realizados, ticket médio, peças, comparação com o mês anterior.
- Ponto de equilíbrio do mês com barra de progresso (quanto falta vender para pagar as despesas fixas) e meta do mês.
- Gráficos: vendas por dia, por forma de pagamento e por canal; despesas fixas por categoria.
- Rankings: peças mais vendidas, maior lucro, encalhadas (sem venda há 60 dias).
- Alertas clicáveis: estoque para repor, reajustes pendentes, produtos em prejuízo ou abaixo da margem, tarefas atrasadas, aniversariantes da semana.
- Cada indicador com "o que é / como calcula / como melhorar".

**4.3 Simuladores (`/simuladores`), nada grava sem confirmar**
- Desconto máximo, aumento de custo, mudança de taxa ou despesa fixa, preço a partir da margem, custo máximo de compra, comparação de meios de pagamento, ponto de equilíbrio, cenários lado a lado.

**4.4 Relatórios (`/relatorios`)**
- Curva ABC por faturamento e por lucro; DRE gerencial mensal (receita, CMV, variáveis, MC, fixas, resultado); giro de estoque e cobertura em dias; vendas por período, cliente e canal.
- Exportação: novas abas na planilha (Painel de Vendas, Dashboard Executivo, DRE, Curva ABC, Giro Estoque, Metas, Alertas) com dados reais, e CSV de cada relatório.

**4.5 Importação do resto da planilha** (pendente: precisa de função no banco e teste com a planilha real)
- Estoque inicial, Mov. Estoque, Vendas antigas (marcadas como importadas), Fornecedores e Clientes.

## Sugestões para depois da Fase 4 (decidir com a proprietária)
- Etiquetas com código de barras por cor e tamanho (o PDV já lê SKU com leitor).
- Comprovante da venda para mandar no WhatsApp da cliente.
- Trocas e devoluções parciais (uma peça do pedido) e vale-troca.
- Pagamento dividido (PIX + cartão) e crediário/fiado com contas a receber.
- Reserva de peça para cliente (sai do disponível sem vender).
- Lista de clientes para reativar (sem comprar há 60 dias) e de aniversariantes, com link de WhatsApp.
- Sugestão de compra por tamanho a partir do giro.
- Fechamento de caixa do dia.
- Repetição de tarefa com exceções (marcar uma ocorrência como feita sem concluir a série).
- Backup automático semanal da planilha no Storage.

## Fase 5: Publicação
- Deploy na Vercel ligado ao GitHub; variáveis de ambiente; domínio.
- Backup: exportação completa (JSON + xlsx) e restauração.

## Fase 6: Qualidade e segurança
- Testes E2E (Playwright) dos fluxos: login, cadastrar produto, vender, recalcular.
- Revisão de RLS, MFA na conta, headers de segurança, performance e responsividade.

## Fase 7: Extensões (sob demanda)
Insumos e fichas técnicas, combos/kits, precificação por canal, contas a pagar/receber e fluxo de caixa, integração com o catálogo do site.
