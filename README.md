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
└── src/                      # (criado na Fase 1)
```

## Como rodar (após a Fase 1)

```bash
cp .env.example .env.local   # preencha com as chaves do Supabase
npm install
npm run dev
npm test
```

## Status

Veja [docs/PROGRESSO.md](docs/PROGRESSO.md). Nada é marcado como pronto sem teste.

## Subir para o GitHub (primeira vez)

1. Crie um repositório **privado** vazio no GitHub chamado `dg-gestao` (sem README).
2. Na pasta do projeto:
   ```bash
   git init -b main   # pule se a pasta já tiver .git
   git add .
   git commit -m "Estrutura inicial e documentação"
   git remote add origin https://github.com/SEU-USUARIO/dg-gestao.git
   git push -u origin main
   ```
3. Abra o repositório no Claude Code e cole o conteúdo de `PROMPT-INICIAL.md`.
