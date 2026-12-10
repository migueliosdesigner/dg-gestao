# Progresso

Registre aqui só o que está **pronto e testado**. Formato: data · fase · o que foi entregue · como foi verificado · pendências.

## 2026-12-08 · Despesas: pagamentos, situação automática e agenda integrada
**Entregue**
- Migration `20261208000012_pagamentos_contas.sql` (só acrescenta; pode rodar duas vezes): tabela `contas_pagamentos` (pagamento ou estorno, data efetiva, forma, valor, observação), protegida como o histórico de vendas (só as funções gravam) e auditada; `registrar_pagamento_conta` (idempotente por chave, recusa valor acima do que falta e data no futuro em São Paulo) e `estornar_pagamento_conta` (com motivo; o original fica no histórico). `pago_centavos`/`pago_em` da conta derivados por gatilho (não dá para marcar à mão). Contas já marcadas como pagas viram um pagamento com a data marcada.
- Despesas: situação automática (Pago, Parcialmente pago, A vencer, Vence hoje, Vencido) pelo dia de São Paulo; "Pagar" com valor, data, forma e observação (parcial mantém o saldo e o vencimento); histórico com "Estornar"; filtros por situação, categoria e período (Mês, Vencidas, Próximos 30 dias); ordem: vencidas, depois vencimentos próximos, quitadas no fim. "Lançar despesas do mês" continua idempotente (índice único despesa+competência, `on conflict do nothing`), agora com teste de clique simultâneo. Conta com pagamento não pode ser excluída (estornar antes).
- Card "Contas do mês": Total, Já pago (verde), Falta pagar (amarelo, com quanto vence em até 3 dias) e Atrasadas (vermelho) em números grandes; valor de cada conta em destaque com a cor da urgência (saldo restante nas parciais).
- Agenda: eventos derivados com IDs estáveis (`venc:`, `pag:`, `aniv:<cliente>:<ano>`, `meta:`), sem tabela de eventos; vencimento original separado da data efetiva do pagamento; estornado some sozinho. Filtros por tipo (Tarefas, Vencimentos, Pagamentos, Aniversários, Metas) com ícone e cor. Tocar num evento abre: conta (Ver conta / Registrar pagamento, que abre o pagamento na tela de Despesas) ou aniversário (Ver perfil / WhatsApp com mensagem). Quadro Hoje com aniversariantes e contas do dia, contas vencidas de qualquer mês e vencimentos dos próximos 7 dias.
- Consistência: DRE (linha de caixa) soma pela data efetiva dos pagamentos, com estornos descontados; competência continua pelas despesas. Início (alertas e Próximos dias) e o gráfico contas a pagar × receber usam o saldo restante (parcial não conta duas vezes). Consultas da agenda pedem só nome, aniversário e telefone da cliente; RLS da dona em tudo.

**Como foi verificado**
- `npm test`: 396 testes (48 arquivos). Novos: `supabase/testes/contas-pagamentos.test.ts` (parcial e integral, chave repetida, valor zero/futuro/forma inválida, estorno sem apagar e ajuste, situação não gravável, histórico imutável pela API, valor abaixo do pago, RLS de outra usuária e anônimo, lançamento do mês simultâneo, backfill e migration rodada duas vezes) e testes puros de situação (hoje/futuro/passado no fuso de SP, virada de mês e ano), totais, filtros, caixa, eventos (IDs estáveis, pagamento × vencimento, 29/02 em anos bissextos e não).
- Lint, typecheck e `next build` sem erros. No navegador, página temporária com dados fictícios (apagada): card e lista em 375 px (escuro) e 1280 px (claro), diálogo de pagamento, quadro Hoje e diálogo de aniversário com WhatsApp.

**Pendente**
- Aplicar a 0012 no Supabase junto com a publicação do código (com o código antigo e a 0012 aplicada, o botão "Paguei" antigo deixa de ter efeito).
- Não testado com dados reais nem em aparelho real.

## 2026-12-06 · Auditoria de segurança, integridade e gráficos do Início
**Entregue**
- Migration `20261206000011_seguranca_historico.sql`: gatilho `proteger_historico` em pedidos, itens, pagamentos, devoluções e movimentos de estoque (só as funções do sistema gravam; API direta não apaga nem altera venda antiga); `hash_requisicao` em pedidos e devoluções (mesma chave com dados diferentes é recusada); `preco_tabela_snapshot_centavos` nos itens; funções antigas de venda sem chave e funções de gatilho sem permissão de execução; auditoria de configurações, metas, variantes e pagamentos; índices novos; `conferir_integridade()`.
- PDV: toda venda passa por `registrar_venda_completa` (sem fallback não idempotente); se a resposta se perde ou a página recarrega, o PDV consulta a venda pela chave antes de permitir nova tentativa. Venda de valor zero (brinde) aceita sem pagamento.
- Cabeçalhos de segurança (`next.config.ts`), funções da Vercel em São Paulo (`vercel.json`, gru1), erro da planilha sem detalhe técnico.
- Início: seção "Análises" com 12 gráficos (resultado mês a mês, categoria, formas de pagamento reais, tamanho, dia da semana, despesas, clientes novas × recorrentes, ticket médio, meta × realizado, mais vendidas, mais lucrativas, contas a pagar × a receber estimado). Dados em `src/lib/relatorios/graficos.ts` (puro, testado) e `src/lib/dados/graficos.ts`. Alertas de conferência no cartão Alertas.
- Backup diário cifrado pelo GitHub Actions (`.github/workflows/backup.yml`, `scripts/backup-fotos.mjs`, `docs/BACKUP.md`).

**Como foi verificado**
- Produção (somente leitura, chave publicável, sem login): todas as tabelas, a view e as funções respondem "permission denied"; cadastro público e login anônimo desligados; nenhum segredo nos scripts do site; rotas protegidas redirecionam.
- `npm test`: 379 testes (novos: `supabase/testes/seguranca.test.ts`, `src/lib/relatorios/graficos.test.ts`). `supabase/testes/concorrencia.sh` num Postgres 16 real: 6 vendas simultâneas da última unidade (1 aprovada, 5 recusadas, saldo 0), 8 reenvios simultâneos da mesma chave (1 pedido, baixa única), cancelar × devolver ao mesmo tempo (estoque volta uma vez), pagamento errado não grava nada. Migration 0011 aplicada duas vezes seguidas sem erro. Dump e restauração completos testados em banco novo.
- Lint, typecheck e build sem erros. Gráficos conferidos com dados fictícios em 1280px e 390px, claro e escuro (página temporária, removida).

**Pendente**
- Aplicar a 0011 no Supabase; configurar os segredos do backup; conferir os gráficos com os dados reais.

## 2026-12-05 · Planejamento
- Estrutura do repositório, CLAUDE.md, documentação (arquitetura, fórmulas, modelo de dados, design, planilha, roadmap).
- Migration inicial do Supabase escrita e **validada localmente em PGlite (Postgres embarcado)**: criação das tabelas, venda atômica com baixa de estoque e snapshot, recusa de estoque insuficiente, auditoria por trigger, isolamento por RLS (outro usuário não vê nem altera; anônimo sem permissão).
- Ainda **não** aplicada num projeto Supabase real.

## 2026-12-05 · Fase 1: Fundação e motor financeiro
**Entregue**
- App Next.js 16 (App Router, TypeScript estrito, Tailwind 4, ESLint) com Vitest, `decimal.js`, Zod, `@supabase/ssr` e `@supabase/supabase-js`.
- `src/lib/financeiro/`: todas as fórmulas de `FORMULAS.md` (CD, DV com detecção de taxa duplicada, rateio percentual ou valor por peça, preço sugerido/mínimo/piso, markup, MC, rateio, lucro e margem estimados, custo máximo, desconto máximo, ponto de equilíbrio com MC% ponderada, itens e pedidos com snapshot), status de rentabilidade e conversão de periodicidade. Tudo em centavos com `decimal.js`, arredondado meio para cima só no resultado.
- `src/lib/formatos.ts`: moeda BRL, percentual, multiplicador, número, data e data/hora pt-BR (fuso de São Paulo), e conversão do que se digita (reais → centavos, % → decimal).
- Supabase: clientes browser/servidor, `src/proxy.ts` (o `middleware.ts` do Next 16) renovando a sessão e protegendo tudo exceto `/login`, e o layout protegido conferindo a sessão de novo no servidor.
- Login só com e-mail e senha, sem cadastro; validação Zod compartilhada; mensagem genérica de erro; redirecionamento pós-login só para caminhos internos.
- Tipos do banco (`database.types.ts`) gerados das migrations por `npm run db:tipos` (Postgres embarcado).
- Identidade DG: tokens claro/escuro de `DESIGN.md`, Playfair Display + Montserrat, monograma oficial DG (`public/marca/logo-dg.png`, também como ícone da aba), sidebar marrom com os 10 módulos, menu de gaveta no celular, alternância de tema. Módulos futuros mostram "Disponível na Fase X" com o que vão fazer, sem dados de exemplo.

**Como foi verificado**
- `npm test`: 94 testes passando (5 arquivos). O exemplo de referência de `FORMULAS.md` é reproduzido valor a valor; casos de borda: denominador ≤ 0 (DV, DV+RF, DV+RF+M ≥ 100%), preço ausente e zero, custo ausente e zero, faturamento ausente/zero, periodicidades, valor por peça sem dupla contagem, taxa duplicada, fronteiras de status, arredondamento só no total do pedido.
- `npm run lint` e `npm run typecheck` sem erros; `npm run build` gera todas as rotas protegidas como dinâmicas.
- No navegador (build de produção, sem Supabase configurado): `/produtos` redireciona para `/login`; a tela de login mostra o aviso de configuração e os erros de validação; tema escuro segue o sistema. Layout com sidebar, tema claro/escuro e menu no celular conferidos com a checagem de sessão desligada temporariamente (alteração descartada, não commitada).

**Pendente / não verificado**
- Projeto Supabase real ainda não existe: login de ponta a ponta, renovação de sessão e RLS no Supabase real **não foram testados**. A migration continua validada só em PGlite.
- Dúvidas para decidir antes da Fase 2/3:
  - A taxa fixa por transação (`formas_pagamento.taxa_fixa_centavos`) não aparece em `FORMULAS.md`. Proposta: entrar em CD como custo por venda.
  - `registrar_venda` grava o custo snapshot sem o valor fixo por peça; com o método "valor por peça" o resultado do pedido precisaria somá-lo (ou gravar `rf_snapshot` equivalente).

## 2026-12-05 · Fase 2: Custos e precificação
**Entregue**
- Motor: taxa fixa por venda (entra em CD), valor por peça editável (substitui fixas ÷ peças), contexto da loja (`montarContextoLoja`), relatório de impacto, reajuste em lote com arredondamento sempre para cima, pedido com valor por peça, taxa fixa uma vez por pedido e desconto no pedido. As duas dúvidas da Fase 1 foram resolvidas assim (ver `FORMULAS.md`).
- Banco (migrations 0002 a 0004): histórico automático de custos e preços por trigger, `salvar_produto`, `aplicar_reajuste` (atômico, recusa se o preço mudou), `importar_planilha`, `registrar_venda` com valor por peça, bucket privado de fotos, `revisado_em` nos relatórios.
- Kit de interface no estilo das telas de referência: Cormorant Garamond nos títulos e números, sidebar agrupada, cartões de indicador com selo Estimado/Realizado, tabelas que viram cartões no celular, diálogos (folha de baixo no celular), avisos, notificações com link "Revisar reajuste".
- Telas: Configurações (com prévia ao vivo e categorias), Despesas, Taxas e canais (taxa %, **taxa fixa por venda editável**, comissão, padrão do preço sugerido), Fornecedores, Produtos (indicadores, busca, filtros por status/categoria/fornecedor/situação, ordenação, seleção múltipla, edição do preço na própria tabela, simulador por forma de pagamento), cadastro de produto (preço ao vivo, foto, gerador de variantes por tamanho, histórico), reajuste em lote, relatórios de reajuste com aprovação ou dispensa, importação da aba Precificação do Excel.
- Toda mudança de despesa, taxa, canal ou configuração que altera preço sugerido gera um relatório; nenhum preço muda sem clique e confirmação da proprietária. Edição de preço leva o "preço esperado" e não grava se ele mudou em outra tela.

**Como foi verificado**
- `npm test`: 169 testes (13 arquivos), incluindo 14 de banco em PGlite (RLS, histórico, `salvar_produto`, atomicidade do reajuste, importação, venda por peça), leitura da planilha (formatos brasileiros, linhas vazias, erros por linha, SKU repetido) e os números da tabela de produtos calculados à mão.
- `npm run lint`, `npm run typecheck` e `npm run build` sem erros.
- No navegador, com uma página temporária de dados fictícios (apagada, não commitada): tabela de produtos, simulador, cadastro com preço ao vivo, reajuste em lote, taxas, fornecedores e despesas, em 1440 px e 375 px.

**Pendente / não verificado**
- As migrations 0002, 0003 e 0004 **não foram aplicadas** no Supabase real; nada desta fase foi testado de ponta a ponta com o banco real (salvar, aprovar reajuste, importar, enviar foto).
- O envio de foto para o Storage não foi testado (depende do bucket da migration 0003).
- A importação lê só a aba Precificação. Estoque, vendas, clientes e as demais abas ficam para as próximas fases. Custos fixos da linha 2 são mostrados, não importados.
- Exportação para Excel: Fase 4.

## 2026-12-05 · Fase 3: Operação do dia a dia
**Entregue**
- Banco (migration 0005): `registrar_venda` calcula o rateio no banco e valida descontos, quantidades e cadastros inativos; `cancelar_pedido` com estorno por devolução; `ajustar_estoque` (contagem); `registrar_entrada` (várias peças, com opção de atualizar o custo).
- **Estoque**: indicadores (peças, valor a custo e a venda, abaixo do mínimo), busca, filtros por categoria e situação, vista tabela (variantes expansíveis) e vista grade cor × tamanho, entrada com várias linhas, contagem com diferença na hora, estoque mínimo editável, tarefa de reposição criada a partir do alerta, histórico de movimentações.
- **Clientes**: cadastro com total comprado, ticket médio, última compra, filtro de aniversariantes do mês, link de WhatsApp e Instagram.
- **PDV**: catálogo com cores e tamanhos e saldo disponível, leitor de código de barras (SKU + Enter), carrinho com quantidade, preço e desconto por peça, desconto do pedido em R$ ou %, forma de pagamento, canal, cliente (com cadastro rápido), prévia de margem (custo, taxas, MC, rateio, resultado), avisos de saldo insuficiente, preço zero e prejuízo; no celular o carrinho fica numa barra fixa.
- **Pedidos**: lista por período com faturamento, ticket médio e peças realizados; detalhe com o resultado da venda só pelos snapshots; cancelamento com motivo.
- **Tarefas**: calendário mês, semana e lista, cores por categoria, recorrência diária/semanal/mensal, atrasadas, prioridade, arrastar para mudar o dia, categorias de tarefa.
- **Planilha atualizada**: `GET /api/planilha` exporta Precificação, Estoque, Mov. Estoque, Vendas, Fornecedores e Clientes no formato da original (ver `PLANILHA.md`). Três erros da planilha original documentados.

**Como foi verificado**
- `npm test`: 228 testes (24 arquivos), incluindo os de banco da Fase 3 em PGlite (entrada, venda com RF, linhas repetidas, descontos, cadastros inativos, estoque negativo, cancelamento uma vez só, contagem), o painel de estoque, o carrinho, os pedidos gravados, os períodos em fuso de São Paulo, a recorrência, a exportação (relida pelo SheetJS e pelo importador) e a conferência com as fórmulas da planilha.
- `npm run lint`, `npm run typecheck` e `npm run build` sem erros.
- No navegador, com página temporária de dados fictícios (apagada, não commitada): estoque (tabela, grade, contagem, entrada com validação de linha vazia), PDV (prévia de margem conferida à mão: total 888,30, MC 430,28, resultado 297,03; bloqueio por saldo insuficiente) e tarefas (mês, semana, edição), em 1024 px e 375 px.

**Pendente / não verificado**
- As migrations 0002 a 0005 **não foram aplicadas** no Supabase real; vendas, cancelamentos, entradas, contagens, clientes, tarefas e o download da planilha **não foram testados com o banco real**.
- Pedidos e clientes não foram vistos no navegador (dependem do banco); só testes e typecheck.
- Em tarefas que repetem, não dá para marcar só uma ocorrência como feita (sugestão registrada no ROADMAP).

## 2026-12-05 · Fase 4: Dashboard, simuladores e relatórios
**Entregue**
- Banco (migration 0006): tabela `metas` com RLS da dona, única por mês.
- Motor puro `src/lib/relatorios/`: vendas realizadas por item (desconto e taxa fixa do pedido repartidos pela receita), resumos e agrupamentos, série diária, DRE mensal, curva ABC, giro e peças paradas, meta e ponto de equilíbrio do mês, aniversariantes e tarefas atrasadas, painel do mês; textos "o que é / como calcula / como melhorar".
- Motor puro `src/lib/simuladores/`: peça, desconto, aumento de custo, meios de pagamento e mudanças na loja. Nada grava.
- **Dashboard** (`/dashboard?mes=`): faturamento, MC, resultado, ticket e peças realizados com comparação ao mês anterior; meta editável e ponto de equilíbrio com barras; vendas por dia, por forma e por canal; 6 meses; mais vendidas, mais e menos lucrativas, paradas; alertas clicáveis (repor, sem estoque, reajustes, prejuízo, abaixo da margem, sem preço, tarefas, aniversários). Selo Realizado/Estimado em cada número.
- **Simuladores** (`/simuladores`): Preço e desconto, Aumento de custo, Meios de pagamento, Taxas e despesas, Ponto de equilíbrio e Cenários lado a lado.
- **Relatórios** (`/relatorios`): vendas por dia, mês, produto, categoria, cliente, forma e canal em 6 períodos; curva ABC por faturamento e por lucro; DRE mensal (12 meses); giro em 30, 90 ou 180 dias. Cada tabela baixa em CSV para o Excel (";", vírgula decimal, acentos certos, proteção contra fórmula).
- **Planilha**: 7 abas novas com dados reais (Painel de Vendas, DRE, Dashboard Executivo, Curva ABC, Metas, Giro Estoque, Alertas; ver `PLANILHA.md`).
- Correção achada na revisão: a exportação da planilha (Fase 3) cortava movimentos e vendas em 1.000 linhas, o limite do Supabase por consulta. Agora tudo é lido em páginas (`buscarTodas`), também nos relatórios.

**Como foi verificado**
- `npm test`: 278 testes (30 arquivos). Pedidos de referência calculados à mão (receita 226,00, MC 100,64, resultado 63,04) e conferidos contra o cálculo do PDV; DRE, ABC (exemplo da planilha), giro, ponto de equilíbrio, projeção e ritmo, aniversário em 29/02, paginação, CSV, simuladores e as abas novas da planilha (arquivo gerado relido célula a célula).
- `npm run lint`, `npm run typecheck` e `next build` sem erros.
- No navegador, com página temporária de dados fictícios (apagada, não commitada): dashboard, simuladores (cada aba conferida à mão: preço 111,88, mínimo 83,23, cenário de custo 122,20, equilíbrio 7.500,00 e 32 peças) e relatórios (as 4 abas), em 1440 px e 375 px. Corrigidos na revisão: erro de hidratação (popover dentro de parágrafo), cartões apertados no celular, gráfico de 6 meses mostrando prejuízo em meses sem venda.

**Pendente / não verificado**
- Migrations 0002 a 0006 **não aplicadas** no Supabase real: dashboard, relatórios, metas e planilha **não foram testados com o banco real**.
- 4.5 (importar Estoque inicial, Mov. Estoque, Vendas antigas, Fornecedores e Clientes da planilha) não foi feito: precisa de uma função no banco e de teste com a planilha real da loja.

## 2026-12-06 · P0: auditoria, integridade e bugs críticos
**Auditoria (sem mudanças necessárias)**
- Motor financeiro: preço sugerido = CD ÷ (1 − DV − RF − M) com denominador validado; MC = receita − impostos − taxas − CMV, sem descontar o rateio (rateio só no preço e no resultado estimado); ticket médio só com pedidos concluídos; CMV pelo custo gravado na venda; compra de estoque não entra como despesa (só como CMV quando vende). Bate com `FORMULAS.md`.
- Banco: RLS em todas as tabelas e no Storage (pasta da dona), `estoque_saldos` com `security_invoker`, venda trava a variante (`for update`) antes de conferir o saldo, então duas vendas da última peça ao mesmo tempo não passam juntas. Anônimo sem acesso.

**Corrigido**
- DRE e resultado do mês: despesa recorrente cadastrada hoje entrava também nos meses anteriores. Agora só conta a partir do mês em que começou.
- Migration 0008 (só acrescenta, não altera nada existente): `registrar_venda_unica` (a mesma venda enviada duas vezes por clique duplo ou rede lenta grava um pedido só) e `salvar_produto_com_estoque` (a peça já nasce com a quantidade de cada tamanho, ao custo da peça, na mesma transação).
- Nova venda: peça sem estoque mostra "sem estoque" e explica que falta dar entrada, com atalho que abre a entrada já na peça. Causa do "estoque 0": o cadastro não pedia quantidade.
- Cadastro de peça: campo Quantidade em cada tamanho/cor novo.
- Produtos: quando os filtros escondem tudo, a tela diz o motivo (desativada, busca, categoria…) e tem "Mostrar todas". A causa exata do "0 de 1" do print não foi reproduzida sem acesso aos dados reais; o PDV mostra a peça, então ela está ativa, e o mais provável é um filtro de situação do preço vindo de um link de alerta ou um texto de busca restaurado pelo navegador (agora desligado com `autoComplete="off"`).
- Se a 0008 ainda não estiver aplicada, a venda e o cadastro caem na função antiga e avisam.

**Como foi verificado**
- `npm test`: 286 testes (31 arquivos), incluindo 4 novos no Postgres embarcado (mesma chave = um pedido e uma baixa; chave nova sem saldo não deixa pedido; cadastro com quantidades e custo; quantidade negativa desfaz tudo) e 1 da DRE.
- `npm run lint`, `npm run typecheck` e `next build` sem erros.

**Pendente**
- Aplicar a 0008 no Supabase (SQL Editor).

## 2026-12-06 · P1: celular primeiro, navegação, nova venda e cadastro rápido
**Entregue**
- Navegação: no celular, barra inferior com Início, Estoque, **Vender** (botão central em destaque), Clientes e Mais (folha com os demais módulos, Ajuda, tema e Sair). No computador, menu lateral agrupado em Dia a dia, Gestão e Configurações, com botão "Nova venda" e opção de recolher (só ícones), lembrada no aparelho. Nomes do dia a dia: Início, Vendas, Agenda, Peças e preços, Preferências.
- Áreas seguras (notch e barra do iPhone), sem zoom ao tocar em campos no iOS.
- Tema: contraste maior no escuro, status com cores próprias no escuro, animações de 150–250 ms e respeito a "reduzir movimento". Avisos aparecem no topo no celular (não cobrem a barra nem o carrinho).
- **Nova venda**: grade com fotos ou lista compacta (lembrada no aparelho); busca sem acento por nome, código, categoria, cor e tamanho; código exato + Enter adiciona direto (leitor de código de barras); atalhos das peças vendidas recentemente; toque na peça abre seletor de cor e tamanho com quantidade disponível e tamanhos sem estoque apagados e explicados; peça com uma opção só entra direto. Carrinho lateral no PC e barra fixa "Ver carrinho" no celular. Pagamento em botões grandes, troco para dinheiro, cliente com cadastro rápido, desconto por peça e na venda (R$ ou %), canal, observações e "quanto sobra" num bloco que abre. Venda em andamento é guardada no aparelho e volta se a página recarregar; "Guardar para depois" deixa vendas em espera para retomar. Ao confirmar: tela de sucesso com comprovante não fiscal pronto para o WhatsApp (da cliente, se tiver telefone válido) e "Nova venda".
- **Cadastro rápido de peça** (`/produtos/novo`): fotos, nome, categoria, custo, preço (com sugerido, mínimo, sobra por peça, status e desconto máximo ao vivo), tamanhos em botões (PP a G3 e U, mais personalizados), cores opcionais, grade de quantidades com "todas com 1/2/3", códigos gerados sozinhos; o resto em "Mais opções". O cadastro completo continua em "Cadastro completo".
- **Fotos**: até 8 por peça (migration 0009, coluna `fotos`), câmera e galeria em botões separados (várias de uma vez), prévia, foto principal, mudar ordem e remover; reduzidas para 1600 px em WebP (JPEG onde não há WebP) com rotação corrigida; enviadas só ao salvar, com nova tentativa, e apagadas se o cadastro falhar (sem arquivos órfãos). Fotos removidas na edição saem do Storage. Também no cadastro completo e na edição.
- Status de preço em linguagem do dia a dia: Preço saudável, Margem abaixo da meta, Venda com prejuízo, Faltam dados.

**Como foi verificado**
- `npm test`: 306 testes (33 arquivos), novos: telefone para WhatsApp, busca sem acento, códigos automáticos.
- `npm run lint`, `npm run typecheck` e `next build` sem erros.
- No navegador, com página temporária de dados fictícios (apagada, não commitada), em 375 px: venda (seletor de tamanho, carrinho, venda recuperada após recarregar), cadastro rápido (tamanhos, quantidades, botão fixo) e menu Mais; em 1280 px: menu lateral e carrinho lateral.

**Pendente**
- Aplicar a migration 0009 no Supabase (sem ela, a peça guarda só a foto principal e o sistema avisa).
- Não testado em iPhone e Android reais (câmera, teclado).
- Pagamento dividido e parcelamento ficam para a P2, com o fechamento de caixa.

## 2026-12-06 · P2: pagamentos, trocas, contas, caixa e clientes
**Entregue**
- **Pagamento dividido e parcelas** na venda: até 3 partes em outras formas além da principal (que fica com o restante), parcelas de 1x a 12x no crédito, troco calculado sobre a parte em dinheiro. A taxa do pedido é a média ponderada pelo valor de cada forma. Comprovante lista cada forma.
- **Trocas e devoluções** no pedido ("Troca ou devolução"): escolher quantas peças de cada item voltaram, marcar defeito (não volta ao estoque), e escolher entre trocar por outra peça (vira crédito e abre a venda com o vale aplicado), devolver o dinheiro (com a forma) ou deixar um vale para depois. O valor já desconta a parte do desconto do pedido. Histórico das devoluções e dos pagamentos no pedido. Pedido com devolução não pode mais ser cancelado.
- **Vale-troca**: aparece na venda (lista de vales com saldo) e na ficha da cliente, com botão "Usar".
- **Relatórios, dashboard e DRE descontam as devoluções** no dia em que acontecem (pedido ao contrário com os snapshots da venda original); devolução não conta como pedido.
- **Contas a pagar** em Despesas e contas: lançar as despesas do mês (sem duplicar), conta avulsa, editar valor do mês, "Paguei"/desfazer, situação (atrasada, vence hoje, em breve, a pagar, paga) e totais do mês; navegação entre meses. Despesa ganhou "Começa em" e "Vence todo dia".
- **Caixa do dia** (novo módulo): entradas por forma (com devoluções descontadas e vale separado), conferência da gaveta (troco inicial + dinheiro recebido − devolvido − retiradas), dinheiro contado, sobra ou falta, observações, fechamento salvo por dia (pode refazer) e navegação por dias.
- **Ficha da cliente** (`/clientes/[id]`): total comprado já sem devoluções, compras, ticket médio, dias sem comprar, vale-troca, tamanhos e preferências, peças que já levou e mensagens prontas para o WhatsApp (aniversário, vale, saudade, novidades, agradecimento), respeitando quem não quer receber novidades. Lista de clientes com busca sem acento e link para a ficha.
- Migration 0010 com testes no Postgres embarcado (10 testes: taxa ponderada, pagamentos que não fecham, idempotência, devolução parcial com desconto, defeito sem estoque, troca com vale e saldo, cancelamento que devolve o saldo, RLS de outra usuária, contas sem duplicar e vencimento no fim do mês).

**Como foi verificado**
- `npm test`: 337 testes (39 arquivos). `npm run lint`, `npm run typecheck` e `next build` sem erros.
- No navegador, em 375 px, com página temporária de dados fictícios (apagada): pagamento dividido (restante e vale), troca/devolução (valor de R$ 90 conferido à mão), contas do mês e caixa do dia.

**Pendente**
- Aplicar a migration 0010 no Supabase. Sem ela: venda com uma forma só (como antes), e as telas de troca, contas e caixa explicam que falta a atualização.
- Precificação simples: o cadastro rápido da P1 já mostra preço sugerido, mínimo e status ao vivo; a revisão da tela de preços fica junto do acabamento da P4.
- Não testado com dados reais nem em aparelhos reais.

## 2026-12-06 · P3: Início, DRE, agenda e central de ajuda
**Entregue**
- **Início** (antigo Dashboard): saudação pelo horário de São Paulo, seletor de mês, ações rápidas (Nova venda, Nova peça, Registrar despesa, Adicionar cliente, Entrada no estoque, que já abrem o formulário certo), indicadores Faturamento, Resultado, Vendas, Ticket médio e Quanto sobra das vendas, cada um comparado com o mês anterior. Uma linha só explica realizado, estimado e projetado (sem selo repetido em cada cartão).
- Alertas ganham **contas atrasadas e vencendo em até 3 dias**; quadro **Próximos dias** com tarefas, contas, aniversários e meta; gráficos sem vendas viram um aviso curto com botão, em vez de gráfico vazio.
- **Guia de primeiros passos** no Início, com passos conferidos nos dados (peça, estoque, despesas, cliente, venda); some quando tudo está feito ou quando ela dispensa, e volta pela Ajuda.
- **DRE**: resumo do mês em linguagem simples (Quanto entrou, Impostos e taxas, Quanto custaram as peças vendidas, Quanto a loja gastou, Quanto sobrou) com link para os lançamentos; tabela mês a mês com linha de **Devoluções e trocas**, despesas por categoria ao tocar em "Quanto a loja gastou" e linha informativa de **contas pagas no mês (caixa)** separada da competência.
- **Agenda** (antiga Tarefas): quadro **Hoje** no topo; vencimentos de contas, aniversários de clientes e metas aparecem sozinhos no mês, na semana e na lista (dá para esconder); atalhos Post, Stories, Reels, Campanha, Lançamento e Compra de fornecedor ao criar tarefa.
- **Central de ajuda** (`/ajuda`): 13 temas com passo a passo, dicas e link para a tela, busca sem acento; o botão de ajuda abre direto no tema da tela em que ela está.

**Como foi verificado**
- `npm test`: 347 testes (41 arquivos), incluindo agenda automática, busca da ajuda, contas pagas por mês e a identidade bruta − descontos − devoluções = receita. `npm run lint`, `npm run typecheck` e `next build` sem erros.
- No navegador, em 375 px e no computador, com página temporária de dados fictícios (apagada): Início, DRE, Agenda e Ajuda.

**Pendente**
- Continua valendo aplicar as migrations 0008 a 0010 no Supabase: sem a 0010, os alertas de contas, a linha de caixa da DRE e os vencimentos na agenda simplesmente não aparecem.
- Não testado com dados reais nem em aparelhos reais.

## 2026-12-06 · P4: complementos de varejo e acabamento
**Entregue**
- **Relatórios por tamanho e por cor** (Relatórios › Vendas): o que mais vende em cada grade.
- **Lista de compras** no Estoque: quanto repor de cada tamanho e cor para 15, 30 ou 60 dias, pelo ritmo de saída dos últimos 30 dias e nunca abaixo do mínimo, com custo estimado; copiar ou mandar no WhatsApp do fornecedor.
- **Etiquetas** (`/estoque/etiquetas`, também pelo botão na ficha da peça): nome, tamanho e cor, preço e código de barras Code 128 do SKU (sem biblioteca externa), folha A4 com 3 por linha; na impressão só as etiquetas aparecem. A venda já achava a variante pelo SKU exato digitado pelo leitor.
- **Divulgar peça** na ficha: no celular abre o menu de compartilhar com a foto; no computador, o WhatsApp com nome, preço, tamanhos e cores disponíveis.
- **Promoção sem prejuízo** para peças paradas: no Giro de estoque e no Início aparece até quanto de desconto dá para dar sem passar do preço mínimo (arredondado para baixo).
- Ajuda atualizada com essas funções. Rolagem lateral indevida no celular corrigida (grades de duas colunas que, no celular, alargavam a tela).

**Avaliado e não feito agora**
- Malinha (prova em casa com reserva de estoque) e crediário (vendas a prazo): precisam de tabelas novas, regra de reserva e cobrança; ficam para quando a loja confirmar que usa, para não criar telas sem uso.
- Curva ABC, giro, histórico de custos e importação/exportação já existiam.
- Testes de navegador automatizados (Playwright) com os fluxos reais exigem login e banco; a conferência foi feita no navegador com páginas temporárias de dados fictícios, e as regras críticas têm testes no Postgres embarcado.

**Como foi verificado**
- `npm test`: 357 testes (45 arquivos), incluindo lista de compras, Code 128 (tabela, verificador calculado à mão), texto de divulgação e promoção sem prejuízo. Lint, typecheck e `next build` sem erros.
- No navegador, em 375 px e no computador: lista de compras (quantidades conferidas à mão: 8, 1 e 1 peça, R$ 955,00), etiquetas e Estoque sem rolagem lateral.

**Pendente**
- Imprimir etiquetas de verdade e testar com o leitor de código de barras da loja.
- Aplicar as migrations 0008 a 0010 no Supabase.

## Próximo passo
Aplicar as migrations 0002 a 0006 no Supabase, desligar o cadastro público, criar a conta da proprietária e conferir tudo com dados reais. Depois, 4.5 (importação do resto da planilha) e Fase 5 (publicação).
