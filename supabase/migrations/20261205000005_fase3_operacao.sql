-- DG Gestão · Fase 3: estoque e PDV
-- - registrar_venda calcula o rateio (RF) no próprio banco (o navegador não manda mais),
--   valida descontos, itens e cadastros inativos, e aceita observações
-- - cancelar_pedido: estorna o estoque com movimentos de devolução, uma vez só
-- - ajustar_estoque: contagem física vira um ajuste com a diferença
-- - registrar_entrada: várias peças de uma vez (compra), com opção de atualizar o custo

drop function if exists public.registrar_venda(jsonb, uuid, uuid, uuid, bigint, numeric, boolean);

create or replace function public.registrar_venda(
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
  v_item jsonb;
  v_var record;
  v_saldo integer;
  v_fp record;
  v_canal record;
  v_taxa_canal numeric := 0;
  v_comissao numeric := 0;
  v_cfg record;
  v_fixo bigint := 0;
  v_rf numeric := 0;
  v_fixas numeric;
  v_qtd integer;
  v_preco bigint;
  v_desc bigint;
  v_receita bigint := 0;
  v_desc_pedido bigint := coalesce(p_desconto_pedido_centavos, 0);
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'pedido sem itens'; end if;
  if v_desc_pedido < 0 then raise exception 'desconto do pedido não pode ser negativo'; end if;

  select * into v_fp from formas_pagamento where id = p_forma_pagamento_id;
  if not found then raise exception 'forma de pagamento inválida'; end if;
  if not v_fp.ativa then raise exception 'a forma de pagamento % está inativa', v_fp.nome; end if;
  if p_canal_id is not null then
    select * into v_canal from canais_venda where id = p_canal_id;
    if not found then raise exception 'canal de venda inválido'; end if;
    if not v_canal.ativo then raise exception 'o canal % está inativo', v_canal.nome; end if;
    v_taxa_canal := v_canal.taxa_percentual;
    v_comissao := v_canal.comissao_percentual;
  end if;
  select * into v_cfg from configuracoes where owner_id = auth.uid();

  -- Rateio das despesas fixas, com a mesma regra do motor (docs/FORMULAS.md)
  v_fixas := despesas_fixas_mensais_centavos();
  if v_cfg.metodo_rateio = 'valor_por_peca' then
    v_fixo := coalesce(
      v_cfg.valor_fixo_por_peca_centavos,
      case when v_cfg.pecas_previstas_mes > 0 then round(v_fixas / v_cfg.pecas_previstas_mes)::bigint else 0 end);
  elsif coalesce(v_cfg.faturamento_referencia_centavos, 0) > 0 then
    v_rf := round(v_fixas / v_cfg.faturamento_referencia_centavos, 6);
    if v_rf >= 1 then v_rf := 0.999999; end if;
  end if;

  insert into pedidos (cliente_id, canal_id, forma_pagamento_id, desconto_pedido_centavos,
                       taxa_pagamento_snapshot, taxa_fixa_pagamento_snapshot_centavos,
                       taxa_canal_snapshot, comissao_snapshot, imposto_snapshot, rf_snapshot, observacoes)
  values (p_cliente_id, p_canal_id, p_forma_pagamento_id, v_desc_pedido,
          v_fp.taxa_percentual, v_fp.taxa_fixa_centavos,
          v_taxa_canal, v_comissao,
          coalesce(v_cfg.aliquota_imposto_venda, 0), v_rf, nullif(trim(p_observacoes), ''))
  returning id into v_pedido;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item->>'quantidade')::integer;
    v_preco := (v_item->>'preco_unitario_centavos')::bigint;
    v_desc := coalesce((v_item->>'desconto_centavos')::bigint, 0);
    if v_qtd is null or v_qtd <= 0 then raise exception 'quantidade inválida'; end if;
    if v_preco is null or v_preco < 0 then raise exception 'preço inválido'; end if;
    if v_desc < 0 or v_desc > v_qtd * v_preco then raise exception 'desconto do item maior que o valor do item'; end if;

    select v.id, v.sku, v.tamanho, v.cor, v.ativo, p.nome,
           coalesce(p.custo_aquisicao_centavos, 0) + p.frete_rateado_centavos
             + p.embalagem_centavos + p.outros_custos_centavos as custo
      into v_var
      from produto_variantes v join produtos p on p.id = v.produto_id
     where v.id = (v_item->>'variante_id')::uuid
       for update of v;
    if not found then raise exception 'variante % não encontrada', v_item->>'variante_id'; end if;
    if not v_var.ativo then raise exception 'a variante % está inativa', v_var.sku; end if;

    -- O saldo já desconta linhas anteriores deste mesmo pedido (mesma transação)
    select saldo into v_saldo from estoque_saldos where variante_id = v_var.id;
    if not p_permitir_estoque_negativo and v_saldo < v_qtd then
      raise exception 'estoque insuficiente para % (saldo %)', v_var.sku, v_saldo;
    end if;

    insert into pedido_itens (pedido_id, variante_id, descricao_snapshot, quantidade,
                              preco_unitario_centavos, desconto_centavos, custo_unitario_snapshot_centavos,
                              fixo_por_peca_snapshot_centavos)
    values (v_pedido, v_var.id, concat_ws(' · ', v_var.nome, v_var.tamanho, v_var.cor),
            v_qtd, v_preco, v_desc, v_var.custo, v_fixo);

    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento)
    values (v_var.id, 'saida', -v_qtd, v_var.custo, v_pedido, 'Pedido');

    v_receita := v_receita + v_qtd * v_preco - v_desc;
  end loop;

  if v_desc_pedido > v_receita then raise exception 'desconto do pedido maior que o total dos itens'; end if;
  return v_pedido;
end $$;

-- ---------------------------------------------------------------
create or replace function public.cancelar_pedido(p_pedido_id uuid, p_motivo text default null)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_status text;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  select status into v_status from pedidos where id = p_pedido_id for update;
  if not found then raise exception 'pedido não encontrado'; end if;
  if v_status = 'cancelado' then raise exception 'este pedido já foi cancelado'; end if;

  update pedidos
     set status = 'cancelado',
         observacoes = concat_ws(E'\n', observacoes, 'Cancelado: ' || coalesce(nullif(trim(p_motivo), ''), 'sem motivo informado'))
   where id = p_pedido_id;

  insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento, observacao)
  select m.variante_id, 'devolucao', -m.quantidade, m.custo_unitario_centavos, p_pedido_id, 'Cancelamento', nullif(trim(p_motivo), '')
    from movimentacoes_estoque m
   where m.pedido_id = p_pedido_id and m.tipo = 'saida';
end $$;

-- ---------------------------------------------------------------
create or replace function public.ajustar_estoque(p_variante_id uuid, p_saldo_contado integer, p_observacao text default null)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_saldo integer;
  v_dif integer;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_saldo_contado is null or p_saldo_contado < 0 then raise exception 'a contagem precisa ser zero ou mais'; end if;
  perform 1 from produto_variantes where id = p_variante_id for update;
  if not found then raise exception 'variante não encontrada'; end if;
  select saldo into v_saldo from estoque_saldos where variante_id = p_variante_id;
  v_dif := p_saldo_contado - coalesce(v_saldo, 0);
  if v_dif <> 0 then
    insert into movimentacoes_estoque (variante_id, tipo, quantidade, documento, observacao)
    values (p_variante_id, 'ajuste', v_dif, 'Contagem', coalesce(nullif(trim(p_observacao), ''), format('Contado %s, sistema tinha %s', p_saldo_contado, coalesce(v_saldo, 0))));
  end if;
  return v_dif;
end $$;

-- ---------------------------------------------------------------
-- p_itens: [{variante_id, quantidade, custo_unitario_centavos?}]
create or replace function public.registrar_entrada(p_itens jsonb, p_documento text default null, p_observacao text default null, p_atualizar_custo boolean default false)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_item jsonb;
  v_qtd integer;
  v_custo bigint;
  v_produto uuid;
  v_n integer := 0;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'nenhuma peça na entrada'; end if;
  if p_atualizar_custo then perform set_config('dg.motivo', 'entrada de estoque', true); end if;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item->>'quantidade')::integer;
    v_custo := (v_item->>'custo_unitario_centavos')::bigint;
    if v_qtd is null or v_qtd <= 0 then raise exception 'quantidade inválida na entrada'; end if;
    if v_custo is not null and v_custo < 0 then raise exception 'custo inválido na entrada'; end if;
    select produto_id into v_produto from produto_variantes where id = (v_item->>'variante_id')::uuid;
    if not found then raise exception 'variante % não encontrada', v_item->>'variante_id'; end if;

    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, documento, observacao)
    values ((v_item->>'variante_id')::uuid, 'entrada', v_qtd, v_custo, nullif(trim(p_documento), ''), nullif(trim(p_observacao), ''));

    if p_atualizar_custo and v_custo is not null then
      update produtos set custo_aquisicao_centavos = v_custo where id = v_produto and custo_aquisicao_centavos is distinct from v_custo;
    end if;
    v_n := v_n + 1;
  end loop;

  perform set_config('dg.motivo', '', true);
  return v_n;
end $$;

revoke execute on function public.registrar_venda(jsonb, uuid, uuid, uuid, bigint, boolean, text) from anon, public;
revoke execute on function public.cancelar_pedido(uuid, text) from anon, public;
revoke execute on function public.ajustar_estoque(uuid, integer, text) from anon, public;
revoke execute on function public.registrar_entrada(jsonb, text, text, boolean) from anon, public;
grant execute on function public.registrar_venda(jsonb, uuid, uuid, uuid, bigint, boolean, text) to authenticated;
grant execute on function public.cancelar_pedido(uuid, text) to authenticated;
grant execute on function public.ajustar_estoque(uuid, integer, text) to authenticated;
grant execute on function public.registrar_entrada(jsonb, text, text, boolean) to authenticated;
