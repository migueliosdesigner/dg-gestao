#!/usr/bin/env bash
# Teste de concorrência num Postgres de verdade (o PGlite tem uma conexão só).
# Uso: PGHOST=/tmp PGPORT=5544 PGUSER=pg bash supabase/testes/concorrencia.sh
# Cria um banco descartável "dg_concorrencia", aplica as migrations (menos Storage) e dispara
# vendas simultâneas. Nunca aponte para o banco de produção.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=dg_concorrencia
DONA=66666666-6666-6666-6666-666666666666
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
P="env PGOPTIONS=-cclient_min_messages=warning psql -q -X -v ON_ERROR_STOP=1 -d $DB"

$P <<'SQL' >/dev/null
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public to anon, authenticated;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
SQL
for f in $(ls supabase/migrations/*.sql | sort); do
  [[ "$f" == *storage* ]] && continue
  $P -f "$f" >/dev/null
done

como() { echo "set role authenticated; select set_config('request.jwt.claim.sub', '$DONA', false); $1"; }
$P -c "insert into auth.users values ('$DONA')" >/dev/null
$P -c "$(como "select public.salvar_produto_com_estoque('{\"sku\":\"ULT\",\"nome\":\"Última\",\"custo_aquisicao_centavos\":1000,\"preco_praticado_centavos\":5000}', '[{\"sku\":\"ULT-U\",\"quantidade_inicial\":1}]'); insert into formas_pagamento (nome) values ('PIX');")" >/dev/null
VAR=$($P -tA -c "select id from produto_variantes where sku='ULT-U'")
FORMA=$($P -tA -c "select id from formas_pagamento limit 1")
venda() { # $1 = chave
  $P -tA -c "$(como "select public.registrar_venda_completa('$1', '[{\"variante_id\":\"$VAR\",\"quantidade\":1,\"preco_unitario_centavos\":5000}]', '[{\"forma_pagamento_id\":\"$FORMA\",\"valor_centavos\":5000}]');")" 2>&1 | grep -E '^[0-9a-f-]{36}$|ERROR' | tail -1 || true
}
falhas=0
confere() { if [[ "$2" == "$3" ]]; then echo "ok   $1"; else echo "FALHOU $1: esperado $3, veio $2"; falhas=$((falhas+1)); fi; }

# 1) Última unidade, 6 vendas simultâneas com chaves diferentes (dois aparelhos): só uma passa.
for i in 1 2 3 4 5 6; do venda "$(cat /proc/sys/kernel/random/uuid)" > /tmp/dgc_$i & done; wait
ok=$(grep -lE '^[0-9a-f-]{36}$' /tmp/dgc_* | wc -l); neg=$(grep -l 'estoque insuficiente' /tmp/dgc_* | wc -l)
confere "última unidade: 1 venda aprovada" "$ok" 1
confere "última unidade: 5 recusadas por estoque" "$neg" 5
confere "saldo final 0 (nunca negativo)" "$($P -tA -c "select sum(quantidade) from movimentacoes_estoque where variante_id='$VAR'")" 0

# 2) Mesma chave enviada 8 vezes ao mesmo tempo (clique repetido, reenvio após timeout, duas abas).
$P -c "$(como "select public.ajustar_estoque('$VAR', 5);")" >/dev/null
CH=$(cat /proc/sys/kernel/random/uuid)
for i in 1 2 3 4 5 6 7 8; do venda "$CH" > /tmp/dgc_$i & done; wait
confere "mesma chave: todas as respostas apontam o mesmo pedido" "$(sort -u /tmp/dgc_[1-8] | wc -l)" 1
confere "mesma chave: um pedido só no banco" "$($P -tA -c "select count(*) from pedidos where chave_idempotencia='$CH'")" 1
confere "mesma chave: estoque baixou uma vez (5 → 4)" "$($P -tA -c "select sum(quantidade) from movimentacoes_estoque where variante_id='$VAR'")" 4

# 3) Cancelamento e devolução do mesmo pedido ao mesmo tempo: só um dos dois vale.
PED=$(cat /tmp/dgc_1)
ITEM=$($P -tA -c "select id from pedido_itens where pedido_id='$PED'")
$P -tA -c "$(como "select public.cancelar_pedido('$PED', 'teste');")" > /tmp/dgc_c 2>&1 &
$P -tA -c "$(como "select public.registrar_devolucao('$(cat /proc/sys/kernel/random/uuid)', '$PED', '[{\"pedido_item_id\":\"$ITEM\",\"quantidade\":1}]', 'devolucao', 'reembolso', '$FORMA');")" > /tmp/dgc_d 2>&1 &
wait
confere "cancelar × devolver: estoque volta uma vez só (4 → 5)" "$($P -tA -c "select sum(quantidade) from movimentacoes_estoque where variante_id='$VAR'")" 5

# 4) Transação atômica: venda que falha no pagamento não deixa pedido, item nem baixa de estoque.
antes=$($P -tA -c "select count(*) from pedidos")
$P -tA -c "$(como "select public.registrar_venda_completa('$(cat /proc/sys/kernel/random/uuid)', '[{\"variante_id\":\"$VAR\",\"quantidade\":1,\"preco_unitario_centavos\":5000}]', '[{\"forma_pagamento_id\":\"$FORMA\",\"valor_centavos\":4000}]');")" >/dev/null 2>&1 || true
confere "pagamento errado: nenhum pedido gravado" "$($P -tA -c "select count(*) from pedidos")" "$antes"
confere "pagamento errado: estoque intacto" "$($P -tA -c "select sum(quantidade) from movimentacoes_estoque where variante_id='$VAR'")" 5

rm -f /tmp/dgc_*
psql -q -d postgres -c "drop database $DB" >/dev/null
[[ $falhas -eq 0 ]] && echo "Concorrência: tudo certo." || { echo "Concorrência: $falhas falha(s)."; exit 1; }
