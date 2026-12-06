# DG Gestão

Sistema privado de gestão da **Dany Gontijo Concept**: precificação inteligente, rentabilidade, estoque, PDV/pedidos, calendário de tarefas e dashboard didático.

> Uso exclusivo da proprietária. Conta única, sem cadastro público.

## Stack

| Camada | Escolha |
|---|---|
| App | Next.js (App Router) + React + TypeScript |
| UI | Tailwind CSS + componentes próprios (identidade DG) |
| Banco e login | Supabase (Postgres + Auth + Row Level Security) |
| Motor financeiro | TypeScript puro em `src/lib/financeiro`, valores em centavos, testado com Vitest |
| Publicação | Vercel |

## Estrutura

```
dg-gestao/
├── CLAUDE.md                 # Regras para o Claude Code trabalhar neste repo
├── PROMPT-INICIAL.md         # Prompt para iniciar o desenvolvimento
├── docs/
│   ├── ARQUITETURA.md        # Decisões técnicas e organização do código
│   ├── FORMULAS.md           # Fórmulas financeiras documentadas (fonte da verdade)
│   ├── MODELO-DE-DADOS.md    # Tabelas, relações e regras
│   ├── DESIGN.md             # Identidade visual e regras de interface
│   ├── PLANILHA.md           # Mapeamento planilha Excel ↔ sistema
│   ├── ROADMAP.md            # Fases e entregas
│   └── PROGRESSO.md          # Diário do que está pronto de verdade
├── supabase/migrations/      # SQL versionado do banco
├── referencia/               # Planilha original e prints de referência
└── src/                      # app Next.js (ver docs/ARQUITETURA.md)
```

## Como rodar

```bash
cp .env.example .env.local   # preencha com as chaves do Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # testes do motor financeiro e utilitários
npm run lint
npm run typecheck
```

### Configurar o Supabase (uma vez)
1. Crie um projeto em supabase.com (região São Paulo).
2. Authentication → Sign In / Providers → Email: desligue **Allow new users to sign up**.
3. Authentication → Users → **Add user → Create new user**: seu e-mail e senha, com **Auto Confirm User** marcado.
4. Aplique as migrations em ordem (0001 a 0011): cole cada arquivo de `supabase/migrations/` no SQL Editor, ou use `npx supabase login`, `npx supabase link --project-ref <ref>` e `npx supabase db push`. A 0007 é obrigatória em projetos criados depois de 30/05/2026 (o Supabase não libera mais as tabelas automaticamente). A 0009 guarda várias fotos por peça. A 0010 liga pagamento dividido, vale-troca, trocas e devoluções, contas a pagar, fechamento de caixa e a ficha da cliente. A 0008 deixa a venda à prova de clique duplo e permite cadastrar a peça já com a quantidade; sem ela o sistema funciona, mas sem essas duas proteções. A 0011 protege o histórico de vendas e estoque contra alteração direta pela API, recusa reenvio da mesma venda com dados diferentes, guarda o preço de tabela de cada item e liga a conferência automática dos alertas. Backup: `docs/BACKUP.md`.
5. Project Settings → API: copie a URL e a chave **anon/publishable** para o `.env.local`. A `service_role` não é usada pelo app.
6. (Opcional) `npx supabase gen types typescript --project-id <ref> --schema public > src/lib/supabase/database.types.ts`.

## Status

Veja [docs/PROGRESSO.md](docs/PROGRESSO.md). Nada é marcado como pronto sem teste.

## Publicar na Vercel
1. vercel.com → **Add New → Project** → importe o repositório `dg-gestao` do GitHub (framework Next.js é detectado; não mude build nem pasta).
2. Em **Environment Variables**, adicione `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (os mesmos valores do `.env.local`). Não coloque a `service_role`.
3. **Deploy**. Depois, no Supabase, em Authentication → URL Configuration, coloque o endereço da Vercel (ex.: `https://dg-gestao.vercel.app`) em **Site URL**.
4. Cada `git push` na `main` publica uma nova versão.
