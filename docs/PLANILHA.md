# Planilha Excel ↔ sistema

Arquivo original: `referencia/planilha-original.xlsx` (21 abas). Objetivo: o sistema **importa** a planilha atual e **exporta** um .xlsx no mesmo formato, mantendo a planilha viva como relatório e backup.

## Mapeamento das abas

| Aba | Destino no sistema | Observação |
|---|---|---|
| Precificação | `produtos` + `configuracoes` + `formas_pagamento` | custos fixos/peças previstas → método "valor por peça" |
| Estoque | view `estoque_saldos` + `produto_variantes.estoque_minimo` | saldo calculado, não importado como valor |
| Mov. Estoque | `movimentacoes_estoque` | tipo Entrada/Saída/Ajuste |
| Vendas | `pedidos` + `pedido_itens` | vendas antigas sem snapshot de custo usam o custo atual, marcadas como "importado" |
| Fornecedores, Clientes | `fornecedores`, `clientes` | 1:1 |
| Listas | `formas_pagamento`, `categorias` | |
| Compras | `movimentacoes_estoque` (entrada) | |
| Contas a Pagar / Receber, Caixa Bancos, Fluxo de Caixa | Fase 7 (financeiro completo) | hoje só exemplos |
| Painel Power BI, Painel de Vendas, Dashboard Executivo, DRE, Curva ABC | Dashboard e Relatórios | **na planilha têm números de exemplo fixos**; no sistema serão calculados de dados reais |
| Metas, Giro Estoque, Alertas | Dashboard / Alertas | vazias na planilha; o sistema implementa |

## Diferenças de fórmula (decisões)
1. **Imposto**: a planilha soma `custo × imposto%` ao custo base. O sistema trata imposto como % **sobre o preço de venda** (como Simples Nacional), dentro de `DV`. Isso evita subestimar o preço.
2. **Custo fixo**: a planilha usa valor fixo por peça (custos fixos ÷ peças previstas). O sistema usa % sobre faturamento por padrão, mas oferece o método da planilha em Configurações (exclusivo, sem dupla contagem).
3. **Preço sugerido**: a planilha usa `custo base / (1 − margem − cartão − comissão)`, que é a mesma lógica da fórmula oficial (`FORMULAS.md`), só que sem o rateio % e sem imposto sobre venda.
4. **Margem aplicada**: igual à planilha (`(P − custo − P×cartão − P×comissão) / P`) quando não há rateio; com rateio vira "margem de lucro estimada".

## Exportação
Gera abas com os mesmos nomes e colunas da planilha original, valores reais e fórmulas simples onde fizer sentido, para que ela continue abrindo no Excel desktop e no Excel Online.
