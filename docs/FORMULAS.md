# Fórmulas financeiras

Fonte da verdade do motor em `src/lib/financeiro/`. Toda fórmula aqui tem teste com o exemplo numérico abaixo.

## Convenções
- Dinheiro em **centavos inteiros** no banco. No motor, `decimal.js`; arredondamento para centavos **só no resultado final**, meio para cima.
- Percentuais em **decimal**: 8% = `0.08`.
- Toda divisão valida o denominador. Denominador `<= 0` → resultado `null` e status **Dados insuficientes** (nunca `Infinity`, `NaN` ou preço negativo).

## Definições

| Termo | Símbolo | O que entra |
|---|---|---|
| Custos diretos unitários | `CD` | custo de aquisição + frete de aquisição rateado + embalagem + outros custos diretos + taxa fixa por venda da forma de pagamento padrão (+ valor fixo por peça, no método "valor por peça") |
| Despesas variáveis % | `DV` | impostos sobre a venda + taxa da forma de pagamento + taxa de marketplace/canal + comissão |
| Rateio de despesas fixas % | `RF` | despesas fixas mensais ÷ faturamento mensal de referência |
| Margem desejada | `M` | definida por produto ou padrão da loja |
| Preço praticado | `P` | preço real de venda (só a usuária altera) |

**Faturamento de referência**: o valor informado em Configurações, ou a média real dos últimos 3 meses de vendas quando a usuária escolher "usar vendas reais". A tela sempre mostra qual fonte está em uso.

**Despesas fixas mensais**: soma das despesas ativas convertidas para mês (anual ÷ 12, trimestral ÷ 3, semanal × 52 ÷ 12, única = fora do rateio).

### Regras contra dupla contagem
- Imposto entra **só** em `DV` (% sobre o preço de venda). Não somar imposto ao custo de aquisição. *(A planilha antiga aplicava imposto sobre o custo; ver `PLANILHA.md`.)*
- Despesa fixa entra **só** via `RF`. O método alternativo "valor fixo por peça" (como na planilha) pode ser escolhido em Configurações, mas é **exclusivo**: com ele, o valor por peça entra em `CD` e `RF = 0`.
  - O valor por peça é **editável**: se a proprietária digitar um valor em Configurações, ele vale no lugar do cálculo `despesas fixas mensais ÷ peças previstas` (e vale mesmo sem peças previstas). Vazio = calcular.
- **Taxa fixa por venda** (R$ por transação, `formas_pagamento.taxa_fixa_centavos`): a da forma padrão entra em `CD` de toda peça, como custo por venda. Numa venda real, entra **uma vez por pedido** como despesa variável (ver "Vendas realizadas").
- Uma mesma taxa não pode estar cadastrada em dois lugares (ex.: comissão no produto e no canal). O motor soma por chave de taxa e acusa duplicidade: cada chave entra **uma vez só** (vale a primeira ocorrência) e as demais origens são listadas como aviso para a usuária corrigir o cadastro.

## Fórmulas

| Resultado | Fórmula |
|---|---|
| Preço sugerido | `CD / (1 − DV − RF − M)` |
| Preço mínimo (lucro zero, cobre fixos) | `CD / (1 − DV − RF)` |
| Piso de contribuição (abaixo disso cada venda dá prejuízo direto) | `CD / (1 − DV)` |
| Markup multiplicador | `P / CD` |
| Markup percentual | `P / CD − 1` |
| Despesas variáveis (R$) | `P × DV` |
| Margem de contribuição (R$) | `MC = P − CD − P × DV` (antes das despesas fixas) |
| Margem de contribuição % | `MC / P` |
| Rateio fixo (R$) | `P × RF` (estimativa gerencial) |
| Lucro estimado (R$) | `MC − P × RF` |
| Margem de lucro estimada | `Lucro estimado / P` |
| Custo máximo de aquisição | `P × (1 − DV − RF − M) − (CD − custo de aquisição)` |
| Ponto de equilíbrio (R$/mês) | `Despesas fixas mensais / MC% média ponderada pelas vendas` |
| Desconto máximo mantendo margem | `1 − Preço sugerido / P` (se negativo, já está abaixo) |

## Reajuste (nunca automático)
- Mudou despesa, taxa, canal ou configuração → o sistema compara o preço sugerido de cada produto antes e depois e grava um **relatório de impacto** (`eventos_recalculo`). Nenhum preço muda até a proprietária aprovar.
- Proposta de preço novo: o alvo (sugerido, `P × (1 ± %)` ou um preço fixo) arredondado **para cima** ao centavo (nunca fica abaixo da margem) e depois, se escolhido, para cima até o próximo final ,90 ou real inteiro. Ex.: sugerido 51,3513… → R$ 51,36; com final ,90 → R$ 51,90.
- Ao aprovar, cada linha leva o preço que a tela mostrava; se o preço mudou nesse meio-tempo, nada é aplicado (`aplicar_reajuste` é atômico).
- Na tela de aprovação, aumentos vêm marcados; reduções de preço só vêm marcadas quando a regra escolhida é reduzir.

**Casos-limite implementados no motor:**
- Sem despesas fixas, `RF = 0` (e valor por peça = 0) mesmo sem faturamento ou peças previstas informados.
- Custo máximo de aquisição fica `null` quando `1 − DV − RF − M <= 0` (não existe preço sugerido). Pode dar negativo: significa que nenhum custo de aquisição atinge a margem com esse preço.
- `CD = 0` deixa o markup indefinido (CD é denominador), então o status é Dados insuficientes.
- Sem `P`, o motor ainda calcula preço sugerido, mínimo e piso (que não dependem de `P`), mas o status é Dados insuficientes.

**Lucro estimado ≠ lucro líquido contábil.** O lucro realizado vem de pedidos (snapshot) menos despesas fixas efetivas do período, e aparece separado no dashboard e na DRE.

## Status de rentabilidade

Com `margem = Lucro estimado / P` e faixa de tolerância `T` (padrão 5 p.p., configurável):

| Status | Condição |
|---|---|
| Dados insuficientes | falta `P` ou `CD`, `P <= 0`, ou algum denominador `<= 0` |
| Prejuízo | `Lucro estimado < 0` |
| Abaixo da margem | `0 <= margem < M` |
| Dentro da margem | `M <= margem <= M + T` |
| Acima da margem | `margem > M + T` |

## Exemplo de referência (vira teste)

Camiseta: aquisição R$ 25,00 · frete R$ 2,00 · embalagem R$ 1,50 · outros R$ 0 → **CD = R$ 28,50**
Imposto 6% + cartão 3,5% → **DV = 0,095** · fixas R$ 3.000 ÷ faturamento R$ 20.000 → **RF = 0,15** · **M = 0,20** · **P = R$ 49,90**

| Resultado | Valor exato | Arredondado |
|---|---|---|
| Preço sugerido | 28,50 / 0,555 = 51,35135… | **R$ 51,35** |
| Preço mínimo | 28,50 / 0,755 = 37,74834… | **R$ 37,75** |
| Piso de contribuição | 28,50 / 0,905 = 31,49171… | **R$ 31,49** |
| Markup multiplicador | 1,750877… | **1,75×** (75,09%) |
| Margem de contribuição | 49,90 − 28,50 − 4,7405 = 16,6595 | **R$ 16,66** (33,39%) |
| Rateio fixo | 7,485 | **R$ 7,49** |
| Lucro estimado | 9,1745 | **R$ 9,17** |
| Margem de lucro estimada | 18,3858% | **18,39%** → **Abaixo da margem** |
| Custo máximo de aquisição | 27,6945 − 3,50 = 24,1945 | **R$ 24,19** |
| Ponto de equilíbrio (se toda venda fosse esta peça) | 3.000 / 0,333858 | **R$ 8.985,86** |

Note que os arredondados não são somados entre si: o lucro (9,17) vem do valor exato 9,1745, não de 16,66 − 7,49.

## Vendas realizadas (pedido)
Por item, gravado no momento da venda: `preco_unitario`, `desconto`, `custo_unitario_snapshot` (CD), `taxas_snapshot` (DV detalhado), `rf_snapshot`.
- Receita do item = `quantidade × preco_unitario − desconto`
- CMV do item = `quantidade × custo_unitario_snapshot`
- Variáveis do item = `receita × DV_snapshot`
- MC do item = `receita − CMV − variáveis`
- Resultado estimado do pedido = soma das MC − soma de `receita × rf_snapshot` − soma de `quantidade × fixo_por_peca_snapshot`
- Método "valor por peça": `rf_snapshot = 0` e cada item grava `fixo_por_peca_snapshot_centavos` (valor digitado ou `round(fixas ÷ peças)`). Esse valor **não** entra no CMV.
- Taxa fixa da forma de pagamento: uma vez por pedido, somada às variáveis.
- Desconto no pedido: reduz receita, variáveis e rateio % proporcionalmente (usa DV/RF do primeiro item).

## Pagamento em várias formas e vale-troca (P2, `src/lib/pdv/pagamentos.ts` e `registrar_venda_completa`)
- O vale-troca paga primeiro (até o saldo), depois as partes digitadas em outras formas; a forma principal fica com o restante. A soma dos pagamentos é sempre igual ao total da venda (troco não entra).
- Taxa do pedido = `Σ(valor_i × taxa_i) ÷ total` (vale não tem taxa), arredondada a 6 casas; taxas fixas das formas usadas somam. É o que vai para `taxa_pagamento_snapshot` e `taxa_fixa_pagamento_snapshot_centavos`.
- Exemplo: R$ 50 no PIX (0%) + R$ 150 no crédito (4%) → `(5000 × 0 + 15000 × 0,04) ÷ 20000 = 0,03`.
- Saldo do vale = valor da devolução − pagamentos com ele em pedidos não cancelados.

## Trocas e devoluções (P2, `src/lib/pdv/devolucoes.ts` e `registrar_devolucao`)
- Valor devolvido de um item = `(q × preço − desconto do item − D × (q × preço − desconto) ÷ Σ itens) × q devolvida ÷ q vendida`, arredondado ao centavo (meio para cima). Ex.: 3 peças de R$ 100 com R$ 30 de desconto no pedido → cada peça devolvida vale R$ 90.
- Nos relatórios, a devolução entra como pedido ao contrário **no dia da devolução**, com os snapshots do pedido original (`pedidoDaDevolucao`): receita, impostos, taxas % e rateio voltam na proporção; o CMV volta só das peças que retornaram ao estoque (peça com defeito continua como custo); a taxa fixa da transação não volta. Não conta como pedido. `devolucoes` nos totais = receita líquida devolvida. Receita bruta e descontos da venda original não mudam: na DRE, **receita de vendas = receita bruta − descontos − devoluções**.
- Pedido com devolução não pode ser cancelado (o estoque voltaria duas vezes).

## Contas a pagar (P2, `gerar_contas_do_mes` e `src/lib/despesas/contas.ts`)
- Cada despesa ativa gera no máximo uma conta por mês (`unique(despesa_id, competencia)`), a partir do mês de início: mensal todo mês; trimestral a cada 3 meses; anual no mês de início; semanal `valor × 52 ÷ 12`; única só no mês da data.
- Vencimento = dia de vencimento da despesa (ou o dia da data de início), limitado ao último dia do mês.
- Situação: paga (tem data de pagamento), atrasada (venceu antes de hoje), vence hoje, vence em breve (até 3 dias), a pagar.
- **Competência × caixa** (P3): a DRE soma despesas pelo mês a que pertencem (competência). A linha informativa "Contas pagas no mês" soma `contas_pagar.valor` pelo mês de `pago_em` (caixa) e não entra no resultado. Vendas no cartão contam no dia da venda; o sistema não acompanha o repasse da maquininha.

## Fechamento de caixa (P2, `src/lib/caixa/resumo.ts`)
- Por forma: entrou (pagamentos das vendas concluídas do dia) − saiu (reembolsos de devoluções do dia) = líquido. Vale-troca aparece separado e não soma no recebido.
- Dinheiro esperado na gaveta = `troco inicial + dinheiro recebido − dinheiro devolvido − retiradas`. Diferença = `contado − esperado`. "Dinheiro" = forma cujo nome contém "dinheiro".

## Lista de compras, promoção e etiquetas (P4)
- **Reposição** (`src/lib/estoque/reposicao.ts`): ritmo = saídas dos últimos 30 dias ÷ 30; alvo = máx(estoque mínimo, ⌈ritmo × dias de estoque desejados⌉) (15, 30 ou 60); sugerido = alvo − máx(saldo, 0), só quando > 0. Só peças e variantes ativas. Custo estimado = custo de compra × sugerido.
- **Promoção sem prejuízo** (`src/lib/relatorios/promocao.ts`), para peças paradas: pontos = ⌊(P − preço mínimo) × 100 ÷ P⌋ (para baixo, nunca passa do mínimo); preço promocional = ⌈P × (100 − pontos) ÷ 100⌉. Menos de 1 ponto de folga: sem sugestão.
- **Etiquetas**: Code 128 B do SKU (`src/lib/etiquetas/code128.ts`); verificador = (104 + Σ valor_i × i) mod 103, valor = código ASCII − 32.

## Estoque (igual à aba Estoque da planilha)
- Saldo da variante = soma dos movimentos (entradas e devoluções positivas, vendas negativas, ajustes com sinal).
- Situação: saldo ≤ 0 → **Sem estoque**; saldo ≤ mínimo → **Repor**; senão **Normal**. A peça mostra a pior situação entre suas cores e tamanhos.
- Valor em estoque = saldo positivo × custo da peça (compra + frete + embalagem + outros). Saldo negativo não vira dinheiro.
- Entradas e saídas do painel são dos últimos 30 dias; ajustes de contagem ficam fora dessas duas colunas.

## PDV (prévia antes de confirmar)
A prévia usa o mesmo `calcularPedido` das vendas gravadas, com as taxas da forma e do canal escolhidos e o rateio calculado igual ao banco (`rateioDaVenda`). Desconto em % do pedido = subtotal líquido × % (meio para cima). O banco recalcula e grava os snapshots na confirmação. O detalhe do pedido recalcula o resultado só com os snapshots (`calcularPedidoGravado`).

## Relatórios e dashboard (Fase 4, `src/lib/relatorios/`)
Tudo sai das vendas **concluídas** e dos snapshots gravados em cada pedido; cancelados e rascunhos não entram. Dia da venda = dia no fuso de São Paulo.
- **Item da venda**: o desconto do pedido e a taxa fixa da forma de pagamento são repartidos entre os itens pela receita de cada um (`desconto_i = D × receita_i ÷ Σ receita`), então a soma dos itens é exatamente o pedido. Impostos e taxas % incidem sobre a receita líquida do item; `rateio_i = receita_i × RF + q × valor fixo por peça`. Pedido sem receita (brinde): a taxa fixa vai inteira no primeiro item.
- **Resumo**: receita = receita bruta − descontos − devoluções; MC = receita − impostos − taxas − CMV; resultado = MC − rateio gravado; ticket médio = receita ÷ pedidos.
- **DRE do mês**: resultado = MC do mês − despesas do mês. Despesas fixas recorrentes convertidas para mês; "outras" = variáveis recorrentes + despesas únicas com data no mês; inativas fora. O mês atual é parcial.
- **Curva ABC**: do maior para o menor valor (faturamento ou lucro); acumulado ≤ 80% → A, ≤ 95% → B, resto → C; o primeiro item é sempre A; valores ≤ 0 ficam em C com participação 0.
- **Giro** (padrão 90 dias): estoque inicial = saldo de hoje − movimentos do período (mínimo 0); médio = (inicial + final) ÷ 2; giro = vendidas ÷ médio; cobertura (dias) = saldo ÷ (vendidas ÷ dias do período). **Parada** = tem estoque e está há 60 dias ou mais sem vender (sem venda nenhuma, conta do primeiro movimento).
- **Ponto de equilíbrio do mês** = despesas do mês ÷ MC% realizada do mês; sem venda no mês, usa a MC% dos 3 meses anteriores.
- **Projeção do mês** = receita até hoje ÷ dias passados × dias do mês (mês fechado = receita real). **Ritmo para a meta** = falta ÷ dias que restam contando hoje, arredondado para cima.
- **Variação** = receita do mês ÷ receita do mês anterior − 1 (sem venda no anterior, não mostra).
- **Início (P3)**: faturamento e ticket comparam em % com o mês anterior; resultado e número de vendas comparam pela diferença (R$ e quantidade), porque % de um resultado negativo engana. Agenda dos próximos 7 dias = tarefas abertas (com repetições) + contas não pagas (atrasadas no topo) + aniversários + meta do mês no dia 1.

## Simuladores (Fase 4, `src/lib/simuladores/`)
Só leitura: usam as fórmulas da precificação com valores trocados e nada grava.
- **Peça**: preço sugerido, mínimo, piso, MC, lucro e margem com custos, margem e preço editáveis (mesmo `calcularPrecificacao`).
- **Desconto**: preço com desconto = `P × (1 − d)` (meio para cima); desconto máximo mantendo a margem = `1 − sugerido ÷ P`; sem prejuízo = `1 − mínimo ÷ P`.
- **Aumento de custo**: novo preço sugerido e o lucro se o preço ficar como está.
- **Meios de pagamento**: para cada forma × canal, DV = imposto + taxa da forma + taxa do canal + comissão, com a taxa fixa da forma no custo; líquido no caixa = preço − taxas (sem imposto).
- **Mudanças na loja** (taxas, despesas fixas, faturamento de referência, margem padrão): remonta o contexto e compara, produto a produto, sugerido e status antes × depois. Não muda nenhum preço praticado.
