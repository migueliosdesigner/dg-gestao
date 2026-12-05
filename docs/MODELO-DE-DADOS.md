# Modelo de dados

SQL em `supabase/migrations/20261205000001_esquema_inicial.sql`. Dinheiro em `*_centavos` (bigint); percentuais `numeric(7,6)` em decimal.

## Tabelas

| Tabela | Para quê | Pontos-chave |
|---|---|---|
| `configuracoes` | Parâmetros da loja (1 linha) | faturamento de referência, fonte (informado/vendas reais), método de rateio, margem padrão, tolerância, alíquota de imposto |
| `categorias` | Categorias de produto, despesa e tarefa | `tipo` + `cor` (cores do calendário e gráficos) |
| `fornecedores`, `clientes` | Cadastros | clientes com Instagram e aniversário (útil para a DG) |
| `despesas` | Despesas fixas/variáveis | periodicidade convertida para mês no motor; `unica` não entra no rateio |
| `formas_pagamento` | PIX, débito, crédito 1x/3x… | taxa % e taxa fixa; uma marcada como padrão para o preço sugerido |
| `canais_venda` | Loja, WhatsApp, Instagram, marketplace | taxa do canal e comissão |
| `produtos` | A peça (modelo) | custos diretos, margem desejada (null = padrão), **preço praticado** |
| `produto_variantes` | Tamanho/cor: a unidade de estoque | SKU próprio, estoque mínimo |
| `movimentacoes_estoque` | Entradas, saídas, ajustes, devoluções | saldo = soma; sinal validado por tipo |
| `estoque_saldos` (view) | Saldo por variante | respeita RLS (`security_invoker`) |
| `pedidos` / `pedido_itens` | PDV e vendas | **snapshot** de custo, preço e taxas; número sequencial |
| `historico_precos` | Toda mudança de custo/preço | motivo + evento de recálculo |
| `eventos_recalculo` | Relatório de impacto | JSON com antes/depois e quais a dona aprovou |
| `tarefas` | Calendário | cor via categoria, prioridade, status, recorrência, origem (alerta) |
| `auditoria` | Log automático | preenchido por trigger; só leitura |

## Relações
```
fornecedores 1─N produtos 1─N produto_variantes 1─N movimentacoes_estoque
categorias   1─N produtos | despesas | tarefas
clientes     1─N pedidos 1─N pedido_itens N─1 produto_variantes
formas_pagamento / canais_venda 1─N pedidos
produtos 1─N historico_precos N─1 eventos_recalculo
```

## Operações atômicas
- `registrar_venda(itens, forma_pagamento, canal, cliente, desconto, rf, permitir_negativo)`: cria pedido + itens com snapshot + saídas de estoque numa transação; bloqueia a variante para evitar venda dupla; recusa estoque insuficiente.
- A fazer na Fase 2: `aplicar_reajuste(evento_id, produtos[])` e `importar_planilha(payload)`.

## Segurança
RLS forçado em todas as tabelas: `owner_id = auth.uid()`. `anon` sem acesso. Validado localmente (PGlite): outro usuário logado não vê nem altera nada; anônimo recebe "permission denied".

## Fora do escopo inicial (Fase 7, se necessário)
`insumos`, `insumo_custos_historico`, `fichas_tecnicas`, `ficha_itens`, `combos/kits`, `contas_pagar/receber`. O modelo já comporta adicioná-las sem quebrar o existente.
