-- DG Gestão · P0: integridade de vendas e cadastro com estoque
-- - Venda idempotente: o mesmo toque repetido (clique duplo, rede lenta, reenvio) não cria dois pedidos.
-- - Cadastro de peça já com a quantidade inicial de cada tamanho/cor, numa transação só
--   (antes a peça nascia com estoque 0 e precisava de uma entrada em outra tela).
-- Nada aqui apaga ou altera dados existentes.

alter table public.pedidos add column if not exists chave_idempotencia uuid;
create unique index if not exists pedidos_chave_idempotencia_unica
  on public.pedidos (owner_id, chave_idempotencia) where chave_idempotencia is not null;
create index if not exists movimentacoes_estoque_pedido on public.movimentacoes_estoque (pedido_id);

-- ---------------------------------------------------------------
-- registrar_venda_unica: chama registrar_venda uma vez por chave.
-- Se a chave já gerou um pedido, devolve o mesmo pedido sem gravar de novo.
-- ---------------------------------------------------------------
create or replace function public.registrar_venda_unica(
  p_chave uuid,
  p_itens jsonb,
  p_forma_pagamento_id uuid,
  p_canal_id uuid default null,
  p_cliente_id uuid default null,
  p_desconto_pedido_centavos bigint default 0,
  p_permitir_estoque_negativo boolean default false,
  p_observacoes text default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_pedido uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da venda ausente'; end if;
  -- Duas chamadas simultâneas com a mesma chave esperam uma pela outra
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_chave::text, 0));
  select id into v_pedido from pedidos where chave_idempotencia = p_chave;
  if found then return v_pedido; end if;

  v_pedido := registrar_venda(p_itens, p_forma_pagamento_id, p_canal_id, p_cliente_id,
                              p_desconto_pedido_centavos, p_permitir_estoque_negativo, p_observacoes);
  update pedidos set chave_idempotencia = p_chave where id = v_pedido;
  return v_pedido;
end $$;

-- ---------------------------------------------------------------
-- salvar_produto_com_estoque: salvar_produto + entrada da quantidade informada em cada variante.
-- p_variantes: como em salvar_produto, mais "quantidade_inicial" (opcional, > 0 gera entrada).
-- ---------------------------------------------------------------
create or replace function public.salvar_produto_com_estoque(p_produto jsonb, p_variantes jsonb, p_documento text default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid;
  v_var jsonb;
  v_qtd integer;
  v_var_id uuid;
  v_custo bigint;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  v_id := salvar_produto(p_produto, p_variantes);
  select coalesce(custo_aquisicao_centavos, 0) + frete_rateado_centavos + embalagem_centavos + outros_custos_centavos
    into v_custo from produtos where id = v_id;

  for v_var in select * from jsonb_array_elements(coalesce(p_variantes, '[]'::jsonb)) loop
    v_qtd := nullif(v_var->>'quantidade_inicial', '')::integer;
    if v_qtd is null or v_qtd = 0 then continue; end if;
    if v_qtd < 0 then raise exception 'a quantidade de % não pode ser negativa', v_var->>'sku'; end if;
    select id into v_var_id from produto_variantes where produto_id = v_id and upper(sku) = upper(v_var->>'sku');
    if not found then raise exception 'variante % não encontrada', v_var->>'sku'; end if;
    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, documento)
    values (v_var_id, 'entrada', v_qtd, v_custo, coalesce(nullif(trim(p_documento), ''), 'Cadastro da peça'));
  end loop;
  return v_id;
end $$;

revoke execute on function public.registrar_venda_unica(uuid, jsonb, uuid, uuid, uuid, bigint, boolean, text) from anon, public;
revoke execute on function public.salvar_produto_com_estoque(jsonb, jsonb, text) from anon, public;
grant execute on function public.registrar_venda_unica(uuid, jsonb, uuid, uuid, uuid, bigint, boolean, text) to authenticated;
grant execute on function public.salvar_produto_com_estoque(jsonb, jsonb, text) to authenticated;
