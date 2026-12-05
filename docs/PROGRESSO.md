# Progresso

Registre aqui só o que está **pronto e testado**. Formato: data · fase · o que foi entregue · como foi verificado · pendências.

## 2026-12-05 · Planejamento
- Estrutura do repositório, CLAUDE.md, documentação (arquitetura, fórmulas, modelo de dados, design, planilha, roadmap).
- Migration inicial do Supabase escrita e **validada localmente em PGlite (Postgres embarcado)**: criação das tabelas, venda atômica com baixa de estoque e snapshot, recusa de estoque insuficiente, auditoria por trigger, isolamento por RLS (outro usuário não vê nem altera; anônimo sem permissão).
- Ainda **não** aplicada num projeto Supabase real.
- Código do app: **não iniciado**.

## Próximo passo
Fase 1 (ver `ROADMAP.md`).
