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
- `registrar_venda(itens, forma_pagamento, canal, cliente, desconto_pedido, permitir_negativo, observacoes)` (versão da Fase 3): cria pedido + itens com snapshot + saídas de estoque numa transação; bloqueia a variante para evitar venda dupla; recusa estoque insuficiente. **Calcula o rateio no próprio banco** (RF = fixas ÷ faturamento de referência, ou valor por peça); o navegador não manda mais. Recusa forma, canal ou variante inativos, quantidade ≤ 0, preço negativo, desconto de item maior que o item e desconto do pedido maior que o total.
- `cancelar_pedido(pedido, motivo)`: marca como cancelado (uma vez só), anota o motivo nas observações e devolve o estoque com movimentos `devolucao` espelhando cada saída. O pedido nunca é apagado.
- `ajustar_estoque(variante, saldo_contado, observacao)`: contagem física; grava um `ajuste` com a diferença (documento "Contagem") e devolve a diferença. Recusa contagem negativa.
- `registrar_entrada(itens[{variante_id, quantidade, custo_unitario_centavos?}], documento, observacao, atualizar_custo)`: entrada de mercadoria com várias linhas; com `atualizar_custo` grava o novo custo de compra (histórico com motivo "entrada de estoque").
- `salvar_produto(produto, variantes)`: grava produto e variantes numa transação; exige pelo menos uma variante; variante tirada da lista é apagada se nunca teve movimento ou venda, senão é desativada.
- `aplicar_reajuste(evento_id, itens[{produto_id, preco_novo_centavos, preco_esperado_centavos}])`: trava as linhas, recusa tudo se algum preço mudou depois do relatório, grava o motivo "reajuste aprovado" no histórico e marca o relatório como revisado (`revisado_em`).
- `importar_planilha({modo_conflito, produtos[]})`: cria categorias e fornecedores (sem diferenciar maiúsculas), produtos com uma variante cada, e atualiza ou pula os SKUs existentes; motivo "importação" no histórico.
- `despesas_fixas_mensais_centavos()`: mesma conversão de periodicidade do motor.
- Trigger `registrar_historico_precos`: toda mudança de custo, frete, embalagem, outros, margem ou preço gera uma linha em `historico_precos` (que só aceita inserir e ler, nunca alterar ou apagar).

## Fase 2: colunas e tabelas novas
- `configuracoes.valor_fixo_por_peca_centavos`: valor por peça digitado (null = calcular).
- `pedido_itens.fixo_por_peca_snapshot_centavos`: despesas fixas por unidade no momento da venda (método valor por peça).
- `eventos_recalculo.revisado_em`: quando o relatório foi aprovado ou dispensado (null = pendente).
- Storage: bucket privado `produtos` (até 5 MB; JPEG, PNG, WebP). Arquivos em `<uid>/<arquivo>`, só a dona lê e grava. `produtos.imagem_url` guarda o caminho; a tela usa links assinados de 1 hora. A foto é reduzida para 1200 px em WebP no navegador antes de enviar.

## Fase 4: metas
- `metas` (migration 0006): `mes` (date, sempre dia 1), `faturamento_centavos` (> 0), `pecas` (opcional), `observacoes`, `owner_id`; única por `(owner_id, mes)`, RLS da dona. Gravada pelo Dashboard (upsert).
- Relatórios e dashboard não usam views novas: leem `pedidos` + `pedido_itens` (snapshots), `movimentacoes_estoque`, `estoque_saldos` e `despesas`, em páginas de 1.000 linhas (o Supabase corta cada consulta em 1.000), e calculam no motor puro `src/lib/relatorios/`.

## P0 a P2: colunas, tabelas e funções novas
- 0008: `pedidos.chave_idempotencia` (única por dona); `registrar_venda_unica` (mesma chave = mesmo pedido); `salvar_produto_com_estoque` (cadastro com quantidade inicial por variante).
- 0009: `produtos.fotos text[]` (até 8 caminhos no Storage; a primeira também vai em `imagem_url`).
- 0010:
  - `clientes.tamanhos`, `clientes.preferencias`, `clientes.aceita_mensagens`.
  - `pedido_pagamentos` (pedido, forma ou vale, valor, parcelas, taxa e nome da forma no momento). A migration criou a linha equivalente para os pedidos antigos.
  - `devolucoes` (pedido, tipo troca/devolução, destino reembolso/vale, forma do reembolso, valor, motivo, chave) e `devolucao_itens` (item do pedido, quantidade, voltou ao estoque, valor).
  - `despesas.dia_vencimento` e `contas_pagar` (despesa de origem ou avulsa, competência = dia 1 do mês, vencimento, `pago_em`).
  - 0012: `contas_pagamentos` (pagamento ou estorno, data efetiva, forma, valor, observação, chave idempotente; só gravado por `registrar_pagamento_conta`/`estornar_pagamento_conta`). `contas_pagar.pago_centavos` e `pago_em` passam a ser derivados por gatilho (pagamentos − estornos; `pago_em` = último pagamento quando quita). Situação calculada na tela (fuso de São Paulo).
  - `fechamentos_caixa` (um por dia: troco inicial, retiradas, esperado, contado, diferença calculada, resumo por forma).
  - Funções: `registrar_venda_completa` (várias formas e vale, idempotente, taxa ponderada), `registrar_devolucao` (idempotente, valida o que ainda pode voltar, movimento `devolucao` para peças boas), `saldo_vale`, `gerar_contas_do_mes` (sem duplicar), e `cancelar_pedido` passa a recusar pedido com devolução.

## Segurança
RLS forçado em todas as tabelas: `owner_id = auth.uid()`. `anon` sem acesso. Validado localmente (PGlite): outro usuário logado não vê nem altera nada; anônimo recebe "permission denied".

## Fora do escopo inicial (Fase 7, se necessário)
`insumos`, `insumo_custos_historico`, `fichas_tecnicas`, `ficha_itens`, `combos/kits`, `contas_receber`. O modelo já comporta adicioná-las sem quebrar o existente.
