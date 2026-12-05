# Arquitetura

## Decisões (e por quê)

| Decisão | Motivo |
|---|---|
| **Next.js (App Router) + TypeScript**, um único app | Front e back no mesmo projeto, deploy direto na Vercel, sem servidor separado para manter. |
| **Supabase desde o início** | Postgres relacional real, login pronto e RLS. Evita migrar de um banco local depois. O plano gratuito atende uma usuária. |
| **Server Actions + Zod** para escritas | Validação igual no formulário e no servidor; sem API REST manual. |
| **Funções Postgres (`rpc`) para operações críticas** | Venda + baixa de estoque, reajuste em lote e importação rodam numa transação só. |
| **Motor financeiro puro em TS** (`src/lib/financeiro`) | Testável sem banco, reutilizado na tela (pré-visualização instantânea), nos simuladores e no servidor. |
| **Centavos inteiros + `decimal.js`** | Elimina erro de ponto flutuante. |
| **Recharts** para gráficos | Leve, React nativo, suficiente para o dashboard. |
| **TanStack Table** para tabelas | Ordenação, filtros, seleção múltipla e edição rápida em tabelas densas. |
| **SheetJS (`xlsx`)** para importar/exportar Excel | Lê a planilha atual e exporta no mesmo formato. |
| **Vitest** (unitário) + **Playwright** (fluxos principais, Fase 6) | Rápidos e padrão do ecossistema. |

## Segurança (usuária única)
- Supabase Auth com e-mail + senha. **Signups desligados** no painel (Authentication → Providers → Email → "Allow new users to sign up" = off). A conta da proprietária é criada manualmente.
- `src/proxy.ts` (no Next.js 16 o antigo `middleware.ts` virou `proxy.ts`) renova a sessão e redireciona tudo que não for `/login` para o login se não houver sessão. O layout de `(app)` confere a sessão de novo no servidor (`getClaims`), então a proteção não depende só do proxy.
- Todas as tabelas com **RLS** e política `owner_id = auth.uid()`. Mesmo com a chave anon exposta, ninguém lê nada sem estar logado como a dona.
- `SUPABASE_SERVICE_ROLE_KEY` só em scripts locais (seed/importação), nunca em código do navegador.
- Recomendado: ativar MFA (TOTP) na conta na Fase 6.

## Organização do código

```
src/
├── app/
│   ├── (auth)/login/            # única rota pública
│   └── (app)/                   # tudo protegido
│       ├── dashboard/
│       ├── produtos/            # cadastro + precificação
│       ├── despesas/            # despesas fixas
│       ├── taxas/               # impostos, formas de pagamento, canais
│       ├── estoque/             # saldos + movimentações
│       ├── pdv/                 # pedidos/vendas
│       ├── tarefas/             # calendário colorido
│       ├── simuladores/
│       ├── relatorios/          # Curva ABC, DRE, exportação
│       └── configuracoes/
├── components/
│   ├── ui/                      # botões, inputs, tabela, tooltip, badge de status
│   └── layout/                  # sidebar, cabeçalho, tema
├── lib/
│   ├── financeiro/              # MOTOR PURO + testes (*.test.ts)
│   ├── recalculo/               # encontra afetados, gera relatório de impacto
│   ├── supabase/                # clientes server/browser/proxy, tipos gerados
│   ├── validacao/               # schemas Zod
│   ├── planilha/                # importação/exportação Excel
│   └── formatos.ts              # moeda BRL, percentuais, datas
└── proxy.ts                     # (Next.js 16: substitui middleware.ts)
```

## Motor de recálculo
1. Alteração em custo, taxa, despesa ou configuração gera um evento.
2. `lib/recalculo` busca produtos afetados (por fornecedor, taxa, categoria ou todos, se mudou `RF`).
3. Recalcula com o motor e compara com o estado anterior.
4. Mostra o **relatório de impacto**: preço anterior, novo sugerido, diferença %, status antes/depois.
5. A usuária escolhe quais preços praticados atualizar (nenhum é alterado sozinho).
6. Tudo gravado em `historico_precos` e `auditoria`.

Os valores calculados (sugerido, MC, status) **não são armazenados como verdade**: são calculados pelo motor a partir dos dados. Uma view/materialização pode existir só para performance do dashboard.
