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

## Problemas encontrados na planilha original (revisão da Fase 3)
1. **Vendas, coluna G (preço unitário)** busca a coluna 12 da Precificação, que é o **Custo base total**, não o preço praticado. Toda venda lançada na planilha sai com o valor do custo.
2. **Precificação, linhas 4 a 7** (os 4 produtos de exemplo) não têm fórmula em Custo fixo por peça, Custo base total e Preço sugerido. Por isso a Margem aplicada aparece como 91,5% (o custo entra como zero). Quem digitou produtos nessas linhas viu margens erradas. Da linha 8 em diante as fórmulas existem.
3. **Estoque, coluna J** valoriza o saldo pela coluna 9 (Custo fixo por peça), não pelo custo da mercadoria.
4. Abas de painel (Painel Power BI, Dashboard Executivo, DRE, Curva ABC, Contas a Pagar/Receber, Caixa Bancos) têm números de exemplo fixos.

O sistema não repete nenhum desses erros. O teste `src/lib/financeiro/planilha.test.ts` confere que, com os mesmos parâmetros (sem imposto e com valor por peça), o preço sugerido e o lucro por peça do sistema são iguais aos da planilha.

## Exportação (Fase 3)
`GET /api/planilha` (botões em Configurações e em Pedidos) baixa `dg-gestao-AAAA-MM-DD.xlsx`, montado por `src/lib/planilha/exportar.ts` (puro e testado):
- **Precificação**: mesmas 21 colunas, valores calculados pelo sistema; linha 2 com custos fixos mensais, peças previstas e `=IFERROR(E2/F2,0)`. Volta pelo importador sem erro (testado).
- **Estoque**: uma linha por cor e tamanho (código = SKU da variante), com `Saldo = D+E−F` e a fórmula de situação da planilha.
- **Mov. Estoque**: entradas, ajustes de contagem (como Entrada/Saída) e devoluções avulsas, com `Valor total = F×G`. Vendas ficam só na aba Vendas, como na planilha (senão a saída contaria duas vezes).
- **Vendas**: só pedidos concluídos, uma linha por peça, com o preço realmente cobrado, o desconto do pedido repartido entre as peças e `Valor total = F×G−H`; Dia, Semana (`WEEKNUM(;2)`), Mês e Ano preenchidos. Vendedor = canal.
- **Fornecedores** e **Clientes**: mesmas colunas.
- Aba **Exportação**: data de geração e as diferenças de fórmula.

As demais abas (painéis, DRE, Curva ABC, financeiro) entram quando os relatórios da Fase 4 e o financeiro da Fase 7 existirem.
