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
- Identidade DG: tokens claro/escuro de `DESIGN.md`, Playfair Display + Montserrat, sidebar marrom com os 10 módulos, menu de gaveta no celular, alternância de tema. Módulos futuros mostram "Disponível na Fase X" com o que vão fazer, sem dados de exemplo.

**Como foi verificado**
- `npm test`: 94 testes passando (5 arquivos). O exemplo de referência de `FORMULAS.md` é reproduzido valor a valor; casos de borda: denominador ≤ 0 (DV, DV+RF, DV+RF+M ≥ 100%), preço ausente e zero, custo ausente e zero, faturamento ausente/zero, periodicidades, valor por peça sem dupla contagem, taxa duplicada, fronteiras de status, arredondamento só no total do pedido.
- `npm run lint` e `npm run typecheck` sem erros; `npm run build` gera todas as rotas protegidas como dinâmicas.
- No navegador (build de produção, sem Supabase configurado): `/produtos` redireciona para `/login`; a tela de login mostra o aviso de configuração e os erros de validação; tema escuro segue o sistema. Layout com sidebar, tema claro/escuro e menu no celular conferidos com a checagem de sessão desligada temporariamente (alteração descartada, não commitada).

**Pendente / não verificado**
- Projeto Supabase real ainda não existe: login de ponta a ponta, renovação de sessão e RLS no Supabase real **não foram testados**. A migration continua validada só em PGlite.
- Logo oficial: usando monograma DG desenhado com a fonte da marca. Para trocar pelos PNGs, salvar em `public/marca/` e ligar `USAR_ARQUIVOS` em `src/components/marca/logo.tsx`.
- Dúvidas para decidir antes da Fase 2/3:
  - A taxa fixa por transação (`formas_pagamento.taxa_fixa_centavos`) não aparece em `FORMULAS.md`. Proposta: entrar em CD como custo por venda.
  - `registrar_venda` grava o custo snapshot sem o valor fixo por peça; com o método "valor por peça" o resultado do pedido precisaria somá-lo (ou gravar `rf_snapshot` equivalente).

## Próximo passo
Fase 2 (ver `ROADMAP.md`), após confirmação da proprietária.
