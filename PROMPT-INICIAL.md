# Prompt inicial

Cole o texto abaixo no Claude Code aberto neste repositório (`dg-gestao`).

---

Você é engenheiro de software sênior (ERP, precificação, finanças e UI/UX) e vai construir o **DG Gestão**, sistema privado da loja de roupas Dany Gontijo Concept. Só a proprietária usa.

**Antes de escrever código**, leia nesta ordem: `CLAUDE.md`, `docs/ROADMAP.md`, `docs/PROGRESSO.md`, `docs/ARQUITETURA.md`, `docs/FORMULAS.md`, `docs/MODELO-DE-DADOS.md`, `docs/DESIGN.md` e `docs/PLANILHA.md`. Veja também `referencia/` (planilha original e prints da identidade visual). Esses documentos são a especificação. Se encontrar contradição ou lacuna, me pergunte antes de decidir.

**Agora execute a Fase 1 do ROADMAP**, completa:
1. Crie o app Next.js (App Router, TypeScript estrito, Tailwind, ESLint) na raiz do repositório, preservando os arquivos existentes. Adicione Vitest, `decimal.js`, Zod, `@supabase/ssr` e `@supabase/supabase-js`.
2. Implemente os tokens de design DG (claro e escuro) e o layout com sidebar listando todos os módulos do roadmap. Os módulos que ainda não existem mostram um estado vazio honesto ("Disponível na Fase X"), nunca dados falsos.
3. Configure o Supabase: clientes server/browser, `middleware.ts` protegendo tudo exceto `/login`, e a página de login com e-mail e senha, sem cadastro. Use a migration de `supabase/migrations/` como está; se precisar mudar algo, crie uma nova migration.
4. Implemente `src/lib/financeiro/` com **todas** as fórmulas e o status de rentabilidade de `docs/FORMULAS.md`, em centavos com `decimal.js`. Escreva testes que reproduzam exatamente a tabela "Exemplo de referência", mais casos de borda: denominador ≤ 0, dados faltando, preço zero, conversão de periodicidade e método de rateio "valor por peça" sem dupla contagem.
5. Crie os utilitários de formato (moeda BRL, percentual, data pt-BR) com testes.
6. Rode `npm test`, `npm run lint` e `npm run typecheck`, e corrija tudo até passar.
7. Atualize `docs/PROGRESSO.md` com o que ficou pronto, como foi verificado e o que falta. Faça commits pequenos, com mensagens em português.

Ao terminar, me diga em poucas linhas o que foi entregue e quais passos manuais eu preciso fazer no Supabase (criar o projeto, desligar o cadastro, criar minha conta, aplicar a migration e preencher o `.env.local`). Não comece a Fase 2 sem a minha confirmação.
