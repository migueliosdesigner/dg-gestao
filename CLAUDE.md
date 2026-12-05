# CLAUDE.md

Sistema privado de gestão da loja de roupas **Dany Gontijo Concept** (revenda de moda feminina). Uma única usuária: a proprietária.

## Antes de qualquer tarefa
1. Leia `docs/PROGRESSO.md` e `docs/ROADMAP.md` para saber em que fase estamos.
2. Para cálculos, `docs/FORMULAS.md` é a fonte da verdade. Mudou fórmula → atualize o doc e os testes no mesmo commit.
3. Para banco, `docs/MODELO-DE-DADOS.md` e `supabase/migrations/`.
4. Para achar código sem ler arquivos inteiros, consulte o grafo: `graphify query "pergunta"`, `graphify explain "símbolo"` (lê `graphify-out/graph.json`). Depois de mudar código, rode `graphify update .`.

## Regras inegociáveis
- **Dinheiro em centavos (inteiros)** no banco e no motor. Percentuais em decimal (0,08 = 8%). Use `decimal.js` em cálculos intermediários; arredonde para centavos só no fim (meio para cima).
- **Motor financeiro puro** em `src/lib/financeiro/`: sem React, sem Supabase, sem I/O. Toda função tem teste com resultado calculado à mão.
- **Nunca alterar o preço praticado automaticamente.** Recálculo só sugere; a usuária aprova.
- **Snapshot em vendas**: cada item de pedido grava custo, preço e taxas do momento. Histórico nunca muda retroativamente.
- **Simuladores não gravam** nada até confirmação explícita.
- **Segurança**: toda tabela tem RLS por `owner_id = auth.uid()`. Cadastro público desligado. Chave `service_role` nunca no cliente.
- **Sem dados inventados** no dashboard. Estimado (cadastro) e realizado (vendas) sempre identificados visualmente.
- **Nada fictício marcado como pronto.** `docs/PROGRESSO.md` só registra o que foi testado.
- Sem APIs pagas de IA para cálculos.

## Convenções
- Interface, textos e nomes de domínio em português (`produtos`, `preco_praticado`). Código/infra em inglês quando for padrão da ferramenta.
- Formatação monetária `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- Validação com Zod compartilhada entre formulário e servidor (Server Actions).
- Escritas críticas (venda + baixa de estoque, reajuste em lote) em transação via função Postgres (`rpc`).
- Commits pequenos, mensagens em português.

## Comandos
- `npm run dev` · `npm test` · `npm run lint` · `npm run typecheck`
- `npm run db:tipos` regera `src/lib/supabase/database.types.ts` a partir das migrations (Postgres embarcado, sem precisar do projeto). Rode sempre que criar uma migration.
- Next.js 16: proteção de rotas fica em `src/proxy.ts` (antigo `middleware.ts`). Antes de usar API do Next, veja `node_modules/next/dist/docs/`.
- `npx supabase db push` para aplicar migrations.

## Ao terminar uma fase
Rode testes, lint e typecheck; corrija; atualize `docs/PROGRESSO.md` com o que foi entregue e o que ficou pendente.
