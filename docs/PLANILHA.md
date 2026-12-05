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
| Painel Power BI, Painel de Vendas, Dashboard Executivo, DRE, Curva ABC | Dashboard e Relatórios | **na planilha têm números de exemplo fixos**; o sistema calcula de dados reais e exporta essas abas (Fase 4) |
| Metas, Giro Estoque, Alertas | Dashboard / Alertas | vazias na planilha; o sistema calcula e exporta (Fase 4) |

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

**Corrigidos em `referencia/planilha-corrigida.xlsx`** (a original fica intacta como referência; gráficos, imagens e formatação preservados, recalcula ao abrir):
1. Vendas G4:G1003 busca a coluna 15 (preço praticado) em `Precificação!$A$4:$O$203`.
2. Precificação I, L e N das linhas 4 a 7 ganharam as mesmas fórmulas das demais linhas (Camiseta Premium passa de 91,5% para 30,4% de margem aplicada).
3. Estoque J4:J203 = `MAX(0; saldo) × (compra + frete + outros custos)`, sem contar saldo negativo.

O sistema não repete nenhum desses erros. O teste `src/lib/financeiro/planilha.test.ts` confere que, com os mesmos parâmetros (sem imposto e com valor por peça), o preço sugerido e o lucro por peça do sistema são iguais aos da planilha.

## Exportação (Fase 3)
`GET /api/planilha` (botões em Configurações e em Pedidos) baixa `dg-gestao-AAAA-MM-DD.xlsx`, montado por `src/lib/planilha/exportar.ts` (puro e testado):
- **Precificação**: mesmas 21 colunas, valores calculados pelo sistema; linha 2 com custos fixos mensais, peças previstas e `=IFERROR(E2/F2,0)`. Volta pelo importador sem erro (testado).
- **Estoque**: uma linha por cor e tamanho (código = SKU da variante), com `Saldo = D+E−F` e a fórmula de situação da planilha.
- **Mov. Estoque**: entradas, ajustes de contagem (como Entrada/Saída) e devoluções avulsas, com `Valor total = F×G`. Vendas ficam só na aba Vendas, como na planilha (senão a saída contaria duas vezes).
- **Vendas**: só pedidos concluídos, uma linha por peça, com o preço realmente cobrado, o desconto do pedido repartido entre as peças e `Valor total = F×G−H`; Dia, Semana (`WEEKNUM(;2)`), Mês e Ano preenchidos. Vendedor = canal.
- **Fornecedores** e **Clientes**: mesmas colunas.
- Aba **Exportação**: data de geração e as diferenças de fórmula.

## Abas de análise (Fase 4)
Montadas por `src/lib/planilha/analise.ts` com as mesmas regras do dashboard e dos relatórios (testado em `analise.test.ts`). São **valores** calculados no dia da exportação, não fórmulas: mudar as abas de cadastro não muda estas; exporte de novo para atualizar.
- **Painel de Vendas**: Indicador/Resultado como na original (vendas de hoje, da semana de segunda a hoje, do mês, do ano, ticket médio), com pedidos e peças; Modalidade/Total vendido (todos os tempos) e vendido no mês; Realizado/Projetado/Meta do mês, mais atingimento, falta, quanto vender por dia e ponto de equilíbrio.
- **DRE**: um mês por coluna, do primeiro mês com venda nos últimos 12 até o atual (marcado com *): receita bruta, descontos, receita líquida, impostos, taxas, custo das peças, MC, despesas fixas e outras, resultado; pedidos, peças, ticket, meta, faturamento ÷ meta, compras de mercadoria (entradas × custo) e estoque atual a custo.
- **Dashboard Executivo**: Indicador/Valor do mês atual e as colunas TOP 5 RENTÁVEIS e MENOR RENTABILIDADE (só produtos com prejuízo no mês, como no Dashboard).
- **Curva ABC**: mesmas colunas da original (Produto, Faturamento, % Part., Acum., Classe, Obs) com faturamento dos últimos 12 meses, mais peças e resultado. O exemplo da original marca 96% acumulado como B; o sistema usa B até 95% (a regra escrita).
- **Metas**: meta, realizado, atingimento, falta, peças (12 meses e meses futuros com meta). **Giro Estoque**: produtos ativos, 90 dias. **Alertas**: a mesma lista do Dashboard, item por item.

Contas a Pagar/Receber, Caixa Bancos e Fluxo de Caixa entram com o financeiro da Fase 7.
