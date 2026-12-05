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

## Fase 3: Operação do dia a dia
- Estoque: saldos por variante, entradas, ajustes, alerta de mínimo.
- PDV: busca rápida, carrinho, desconto, forma de pagamento, canal, cliente opcional, resumo com CMV e margem; grava via `registrar_venda`. Funciona bem no celular.
- Histórico de pedidos e cancelamento (estorno de estoque).
- Calendário de tarefas: mês/semana/lista, cores por categoria, arrastar, recorrência, criar tarefa a partir de alertas.

## Fase 4: Dashboard, simuladores e relatórios
- Dashboard didático: indicadores da especificação, estimado vs realizado, tooltips (o que é / como calcula / como melhorar), rankings, despesas por categoria, alertas de reajuste, metas.
- Simuladores: desconto, aumento de custo, mudança de taxa/despesa fixa, preço mínimo/sugerido, margem a partir do preço, custo máximo, meios de pagamento, ponto de equilíbrio, comparação de cenários. Nada grava sem confirmar.
- Relatórios: Curva ABC, DRE gerencial, giro de estoque; exportação .xlsx no formato da planilha e CSV.

## Fase 5: Publicação
- Deploy na Vercel ligado ao GitHub; variáveis de ambiente; domínio.
- Backup: exportação completa (JSON + xlsx) e restauração.

## Fase 6: Qualidade e segurança
- Testes E2E (Playwright) dos fluxos: login, cadastrar produto, vender, recalcular.
- Revisão de RLS, MFA na conta, headers de segurança, performance e responsividade.

## Fase 7: Extensões (sob demanda)
Insumos e fichas técnicas, combos/kits, precificação por canal, contas a pagar/receber e fluxo de caixa, integração com o catálogo do site.
