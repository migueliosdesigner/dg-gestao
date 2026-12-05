# Design

Referências visuais em `referencia/telas/` (site da DG e editor de catálogo). O sistema é novo, mas segue a mesma identidade.

## Identidade DG
| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--marrom` | `#3E2016` | `#F3E8DC` | sidebar, botões primários, títulos |
| `--creme` | `#F3E8DC` | `#1E1410` | fundo principal |
| `--papel` | `#FCFAF6` | `#2A1D17` | cartões, tabelas, inputs |
| `--caramelo` | `#C9A27E` | `#C9A27E` | destaques, item ativo da sidebar, foco |
| `--texto` | `#3E2016` | `#F3E8DC` | texto principal |
| `--texto-suave` | `#7A6458` | `#B9A79B` | legendas, labels |
| `--linha` | `#E6D9CB` | `#3B2C24` | bordas e divisórias |

Status de rentabilidade (discretos, com ícone + texto, nunca só cor):
Prejuízo `#A23B2A` · Abaixo `#C08A2E` · Dentro `#4F7A4A` · Acima `#2F6B6B` · Dados insuficientes `#8C8C8C`.

Tipografia: títulos e números de destaque em serifada de alto contraste (**Cormorant Garamond**, como nas telas de referência), interface em sans geométrica (Montserrat), números tabulares (`font-variant-numeric: tabular-nums`).

## Regras de interface
- Sidebar fixa com módulos **agrupados** (Operação · Precificação e custos · Análise · Sistema), rótulos pequenos em caramelo; conteúdo denso e legível. Nada de excesso de cards, gradientes, sombras pesadas ou animações gratuitas.
- Indicadores (KPI): rótulo pequeno, número grande na serifada, selo "Estimado" (tracejado) ou "Realizado" (sólido).
- Tabelas no computador viram listas de cartões no celular. Formulários e o simulador abrem como diálogo central no computador e folha de baixo no celular.
- Tabela de produtos: simulador fixo ao lado só em telas ≥ 1536 px; abaixo disso, clicar na linha abre o simulador em diálogo.
- Campo calculado: fundo `--calculado`; preço sugerido em serifada grande.
- **Editável vs calculado**: campo editável tem fundo `--papel` e borda; campo calculado é texto sem borda, com fundo levemente creme e ícone ƒ ao passar o mouse mostrando a fórmula.
- **Estimado vs realizado**: rótulo "Estimado" (contorno tracejado) e "Realizado" (sólido) em todo indicador.
- **Dashboard didático**: cada métrica tem ícone (?) com tooltip: *o que é*, *como é calculada*, *como melhorar*.
- Tabelas: pesquisa instantânea, filtros, ordenação, seleção múltipla, edição rápida na célula.
- Estados vazios explicam o próximo passo ("Cadastre sua primeira despesa para calcular o rateio").
- Moeda `R$ 1.234,56`; datas `dd/mm/aaaa`; semana começa na segunda.
- Responsivo: PDV e Tarefas precisam funcionar bem no celular.

## Calendário de tarefas
- Visões mês / semana / lista. Arrastar para mudar a data.
- Categorias com cor própria (ex.: Compras, Financeiro, Marketing, Atendimento, Pessoal), editáveis.
- Prioridade, status (a fazer / fazendo / feito), recorrência simples (diária, semanal, mensal).
- Alertas do sistema (estoque mínimo, conta a vencer, produto abaixo da margem) podem virar tarefa com um clique.
