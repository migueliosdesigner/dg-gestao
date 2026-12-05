# Progresso

Registre aqui só o que está **pronto e testado**. Formato: data · fase · o que foi entregue · como foi verificado · pendências.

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

## Próximo passo
Aplicar as migrations 0002 a 0004 no Supabase, criar a conta da proprietária e conferir as telas com dados reais. Depois, Fase 3 (estoque, PDV e calendário), após confirmação.
