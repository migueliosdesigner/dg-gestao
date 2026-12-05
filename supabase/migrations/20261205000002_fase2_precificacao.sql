-- DG Gestão · Fase 2: custos e precificação
-- - Valor fixo por peça editável (configuracoes) e gravado na venda (pedido_itens)
-- - Histórico automático de custos e preços (trigger)
-- - Funções atômicas: salvar_produto, aplicar_reajuste, importar_planilha
-- - registrar_venda passa a gravar o valor fixo por peça e zera o RF nesse método


-- ---------------------------------------------------------------
-- Colunas novas
-- ---------------------------------------------------------------
alter table public.configuracoes
  add column valor_fixo_por_peca_centavos bigint check (valor_fixo_por_peca_centavos >= 0);
comment on column public.configuracoes.valor_fixo_por_peca_centavos is
  'Método valor por peça: valor digitado pela dona. null = calcular despesas fixas mensais ÷ peças previstas.';

alter table public.pedido_itens
  add column fixo_por_peca_snapshot_centavos bigint not null default 0 check (fixo_por_peca_snapshot_centavos >= 0);
comment on column public.pedido_itens.fixo_por_peca_snapshot_centavos is
  'Parcela das despesas fixas por unidade no momento da venda (método valor por peça). Fora do CMV.';

create index on public.historico_precos (owner_id, criado_em desc);
create index on public.eventos_recalculo (owner_id, criado_em desc);

-- ---------------------------------------------------------------
-- Despesas fixas mensais (mesma regra do motor: anual ÷ 12, trimestral ÷ 3, semanal × 52 ÷ 12, única fora)
-- ---------------------------------------------------------------
create or replace function public.despesas_fixas_mensais_centavos()
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce(sum(case periodicidade
           when 'mensal' then valor_centavos::numeric
           when 'anual' then valor_centavos::numeric / 12
           when 'trimestral' then valor_centavos::numeric / 3
           when 'semanal' then valor_centavos::numeric * 52 / 12
           else 0 end), 0)
    from despesas
   where owner_id = auth.uid() and ativa and tipo = 'fixa';
$$;

-- ---------------------------------------------------------------
-- Histórico automático de custos e preços
-- O motivo vem de set_config('dg.motivo') quando a escrita é feita por uma função
-- (reajuste aprovado, importação); edição direta grava 'edição'.
-- ---------------------------------------------------------------
create or replace function public.registrar_historico_precos()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  v_motivo text := coalesce(nullif(current_setting('dg.motivo', true), ''), case when tg_op = 'INSERT' then 'cadastro' else 'edição' end);
  v_evento uuid := nullif(current_setting('dg.evento_id', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    if new.custo_aquisicao_centavos is not null then
      insert into historico_precos (owner_id, produto_id, campo, valor_novo_centavos, motivo, evento_recalculo_id)
      values (new.owner_id, new.id, 'custo_aquisicao', new.custo_aquisicao_centavos, v_motivo, v_evento);
    end if;
    if new.preco_praticado_centavos is not null then
      insert into historico_precos (owner_id, produto_id, campo, valor_novo_centavos, motivo, evento_recalculo_id)
      values (new.owner_id, new.id, 'preco_praticado', new.preco_praticado_centavos, v_motivo, v_evento);
    end if;
    return new;
  end if;

  if new.custo_aquisicao_centavos is distinct from old.custo_aquisicao_centavos then
    insert into historico_precos (owner_id, produto_id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'custo_aquisicao', old.custo_aquisicao_centavos, new.custo_aquisicao_centavos, v_motivo, v_evento);
  end if;
  if new.frete_rateado_centavos is distinct from old.frete_rateado_centavos then
    insert into historico_precos (owner_id, produto_id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'frete', old.frete_rateado_centavos, new.frete_rateado_centavos, v_motivo, v_evento);
  end if;
  if new.embalagem_centavos is distinct from old.embalagem_centavos then
    insert into historico_precos (owner_id, produto_id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'embalagem', old.embalagem_centavos, new.embalagem_centavos, v_motivo, v_evento);
  end if;
  if new.outros_custos_centavos is distinct from old.outros_custos_centavos then
    insert into historico_precos (owner_id, produto_id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'outros_custos', old.outros_custos_centavos, new.outros_custos_centavos, v_motivo, v_evento);
  end if;
  if new.preco_praticado_centavos is distinct from old.preco_praticado_centavos then
    insert into historico_precos (owner_id, produto_id, campo, valor_anterior_centavos, valor_novo_centavos, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'preco_praticado', old.preco_praticado_centavos, new.preco_praticado_centavos, v_motivo, v_evento);
  end if;
  if new.margem_desejada is distinct from old.margem_desejada then
    insert into historico_precos (owner_id, produto_id, campo, margem_anterior, margem_nova, motivo, evento_recalculo_id)
    values (new.owner_id, new.id, 'margem_desejada', old.margem_desejada, new.margem_desejada, v_motivo, v_evento);
  end if;
  return new;
end $$;

create trigger t_hist_produtos
  after insert or update of custo_aquisicao_centavos, frete_rateado_centavos, embalagem_centavos,
                            outros_custos_centavos, preco_praticado_centavos, margem_desejada
  on public.produtos for each row execute function public.registrar_historico_precos();

-- Histórico e auditoria nunca são apagados nem editados pela interface
drop policy dona_total on public.historico_precos;
create policy dona_le_historico on public.historico_precos for select to authenticated using (owner_id = auth.uid());
create policy dona_insere_historico on public.historico_precos for insert to authenticated with check (owner_id = auth.uid());

-- ---------------------------------------------------------------
-- salvar_produto: produto + variantes numa transação
-- p_produto: campos de produtos (id opcional = criar)
-- p_variantes: [{id?, sku, tamanho, cor, estoque_minimo, ativo}]
-- Variante que sumiu da lista é apagada se nunca teve movimento; senão é desativada.
-- ---------------------------------------------------------------
create or replace function public.salvar_produto(p_produto jsonb, p_variantes jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := nullif(p_produto->>'id', '')::uuid;
  v_var jsonb;
  v_mantidas uuid[] := '{}';
  v_var_id uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if jsonb_array_length(coalesce(p_variantes, '[]'::jsonb)) = 0 then
    raise exception 'o produto precisa de pelo menos um tamanho/cor (variante)';
  end if;

  if v_id is null then
    insert into produtos (sku, nome, categoria_id, fornecedor_id, colecao, imagem_url,
                          custo_aquisicao_centavos, frete_rateado_centavos, embalagem_centavos, outros_custos_centavos,
                          margem_desejada, preco_praticado_centavos, ativo, observacoes)
    values (p_produto->>'sku', p_produto->>'nome',
            nullif(p_produto->>'categoria_id', '')::uuid, nullif(p_produto->>'fornecedor_id', '')::uuid,
            nullif(p_produto->>'colecao', ''), nullif(p_produto->>'imagem_url', ''),
            (p_produto->>'custo_aquisicao_centavos')::bigint,
            coalesce((p_produto->>'frete_rateado_centavos')::bigint, 0),
            coalesce((p_produto->>'embalagem_centavos')::bigint, 0),
            coalesce((p_produto->>'outros_custos_centavos')::bigint, 0),
            (p_produto->>'margem_desejada')::numeric,
            (p_produto->>'preco_praticado_centavos')::bigint,
            coalesce((p_produto->>'ativo')::boolean, true),
            nullif(p_produto->>'observacoes', ''))
    returning id into v_id;
  else
    update produtos set
      sku = p_produto->>'sku',
      nome = p_produto->>'nome',
      categoria_id = nullif(p_produto->>'categoria_id', '')::uuid,
      fornecedor_id = nullif(p_produto->>'fornecedor_id', '')::uuid,
      colecao = nullif(p_produto->>'colecao', ''),
      imagem_url = nullif(p_produto->>'imagem_url', ''),
      custo_aquisicao_centavos = (p_produto->>'custo_aquisicao_centavos')::bigint,
      frete_rateado_centavos = coalesce((p_produto->>'frete_rateado_centavos')::bigint, 0),
      embalagem_centavos = coalesce((p_produto->>'embalagem_centavos')::bigint, 0),
      outros_custos_centavos = coalesce((p_produto->>'outros_custos_centavos')::bigint, 0),
      margem_desejada = (p_produto->>'margem_desejada')::numeric,
      preco_praticado_centavos = (p_produto->>'preco_praticado_centavos')::bigint,
      ativo = coalesce((p_produto->>'ativo')::boolean, true),
      observacoes = nullif(p_produto->>'observacoes', '')
    where id = v_id;
    if not found then raise exception 'produto não encontrado'; end if;
  end if;

  for v_var in select * from jsonb_array_elements(p_variantes) loop
    v_var_id := nullif(v_var->>'id', '')::uuid;
    if v_var_id is null then
      insert into produto_variantes (produto_id, sku, tamanho, cor, estoque_minimo, ativo)
      values (v_id, v_var->>'sku', nullif(v_var->>'tamanho', ''), nullif(v_var->>'cor', ''),
              coalesce((v_var->>'estoque_minimo')::integer, 0), coalesce((v_var->>'ativo')::boolean, true))
      returning id into v_var_id;
    else
      update produto_variantes set
        sku = v_var->>'sku',
        tamanho = nullif(v_var->>'tamanho', ''),
        cor = nullif(v_var->>'cor', ''),
        estoque_minimo = coalesce((v_var->>'estoque_minimo')::integer, 0),
        ativo = coalesce((v_var->>'ativo')::boolean, true)
      where id = v_var_id and produto_id = v_id;
      if not found then raise exception 'variante % não pertence ao produto', v_var_id; end if;
    end if;
    v_mantidas := v_mantidas || v_var_id;
  end loop;

  -- Variantes removidas da lista
  update produto_variantes v set ativo = false
   where v.produto_id = v_id and not (v.id = any(v_mantidas))
     and (exists (select 1 from movimentacoes_estoque m where m.variante_id = v.id)
          or exists (select 1 from pedido_itens i where i.variante_id = v.id));
  delete from produto_variantes v
   where v.produto_id = v_id and not (v.id = any(v_mantidas))
     and not exists (select 1 from movimentacoes_estoque m where m.variante_id = v.id)
     and not exists (select 1 from pedido_itens i where i.variante_id = v.id);

  return v_id;
end $$;

-- ---------------------------------------------------------------
-- aplicar_reajuste: aplica os preços aprovados de um relatório de impacto, numa transação.
-- p_itens: [{"produto_id": "...", "preco_novo_centavos": 5190, "preco_esperado_centavos": 4990}]
-- preco_esperado protege contra editar um preço que mudou depois do relatório.
-- ---------------------------------------------------------------
create or replace function public.aplicar_reajuste(p_evento_id uuid, p_itens jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_item jsonb;
  v_atual bigint;
  v_novo bigint;
  v_ids uuid[] := '{}';
  v_produto uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  perform 1 from eventos_recalculo where id = p_evento_id;
  if not found then raise exception 'relatório de reajuste não encontrado'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'nenhum preço selecionado'; end if;

  perform set_config('dg.motivo', 'reajuste aprovado', true);
  perform set_config('dg.evento_id', p_evento_id::text, true);

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_produto := (v_item->>'produto_id')::uuid;
    v_novo := (v_item->>'preco_novo_centavos')::bigint;
    if v_novo is null or v_novo <= 0 then raise exception 'preço novo inválido'; end if;

    select preco_praticado_centavos into v_atual from produtos where id = v_produto for update;
    if not found then raise exception 'produto % não encontrado', v_produto; end if;
    if v_item ? 'preco_esperado_centavos'
       and v_atual is distinct from (v_item->>'preco_esperado_centavos')::bigint then
      raise exception 'o preço de um produto mudou depois do relatório; gere o relatório de novo';
    end if;

    update produtos set preco_praticado_centavos = v_novo where id = v_produto;
    v_ids := v_ids || v_produto;
  end loop;

  update eventos_recalculo
     set aprovados = (select array_agg(distinct x) from unnest(aprovados || v_ids) as x)
   where id = p_evento_id;

  perform set_config('dg.motivo', '', true);
  perform set_config('dg.evento_id', '', true);
  return array_length(v_ids, 1);
end $$;

-- ---------------------------------------------------------------
-- importar_planilha: categorias, fornecedores e produtos (com variante única) numa transação.
-- p_dados: {"modo_conflito": "atualizar"|"pular",
--           "produtos": [{"sku","nome","categoria","fornecedor","custo_aquisicao_centavos",
--                         "frete_rateado_centavos","outros_custos_centavos","margem_desejada","preco_praticado_centavos"}]}
-- ---------------------------------------------------------------
create or replace function public.importar_planilha(p_dados jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_p jsonb;
  v_cat uuid;
  v_forn uuid;
  v_prod uuid;
  v_existe uuid;
  v_modo text := coalesce(p_dados->>'modo_conflito', 'pular');
  v_criados int := 0;
  v_atualizados int := 0;
  v_pulados int := 0;
  v_forn_criados int := 0;
  v_cat_criadas int := 0;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if v_modo not in ('atualizar', 'pular') then raise exception 'modo de conflito inválido'; end if;
  perform set_config('dg.motivo', 'importação', true);

  for v_p in select * from jsonb_array_elements(coalesce(p_dados->'produtos', '[]'::jsonb)) loop
    if coalesce(trim(v_p->>'sku'), '') = '' or coalesce(trim(v_p->>'nome'), '') = '' then
      raise exception 'linha sem código ou nome';
    end if;

    v_cat := null;
    if coalesce(trim(v_p->>'categoria'), '') <> '' then
      select id into v_cat from categorias where tipo = 'produto' and lower(nome) = lower(trim(v_p->>'categoria'));
      if v_cat is null then
        insert into categorias (tipo, nome) values ('produto', trim(v_p->>'categoria')) returning id into v_cat;
        v_cat_criadas := v_cat_criadas + 1;
      end if;
    end if;

    v_forn := null;
    if coalesce(trim(v_p->>'fornecedor'), '') <> '' then
      select id into v_forn from fornecedores where lower(nome) = lower(trim(v_p->>'fornecedor')) limit 1;
      if v_forn is null then
        insert into fornecedores (nome) values (trim(v_p->>'fornecedor')) returning id into v_forn;
        v_forn_criados := v_forn_criados + 1;
      end if;
    end if;

    select id into v_existe from produtos where sku = trim(v_p->>'sku');
    if v_existe is not null then
      if v_modo = 'pular' then
        v_pulados := v_pulados + 1;
        continue;
      end if;
      update produtos set
        nome = trim(v_p->>'nome'),
        categoria_id = coalesce(v_cat, categoria_id),
        fornecedor_id = coalesce(v_forn, fornecedor_id),
        custo_aquisicao_centavos = coalesce((v_p->>'custo_aquisicao_centavos')::bigint, custo_aquisicao_centavos),
        frete_rateado_centavos = coalesce((v_p->>'frete_rateado_centavos')::bigint, frete_rateado_centavos),
        outros_custos_centavos = coalesce((v_p->>'outros_custos_centavos')::bigint, outros_custos_centavos),
        margem_desejada = coalesce((v_p->>'margem_desejada')::numeric, margem_desejada),
        preco_praticado_centavos = coalesce((v_p->>'preco_praticado_centavos')::bigint, preco_praticado_centavos)
      where id = v_existe;
      v_atualizados := v_atualizados + 1;
    else
      insert into produtos (sku, nome, categoria_id, fornecedor_id, custo_aquisicao_centavos,
                            frete_rateado_centavos, outros_custos_centavos, margem_desejada, preco_praticado_centavos)
      values (trim(v_p->>'sku'), trim(v_p->>'nome'), v_cat, v_forn,
              (v_p->>'custo_aquisicao_centavos')::bigint,
              coalesce((v_p->>'frete_rateado_centavos')::bigint, 0),
              coalesce((v_p->>'outros_custos_centavos')::bigint, 0),
              (v_p->>'margem_desejada')::numeric,
              (v_p->>'preco_praticado_centavos')::bigint)
      returning id into v_prod;
      insert into produto_variantes (produto_id, sku) values (v_prod, trim(v_p->>'sku'));
      v_criados := v_criados + 1;
    end if;
  end loop;

  perform set_config('dg.motivo', '', true);
  return jsonb_build_object(
    'produtos_criados', v_criados, 'produtos_atualizados', v_atualizados, 'produtos_pulados', v_pulados,
    'fornecedores_criados', v_forn_criados, 'categorias_criadas', v_cat_criadas);
end $$;

-- ---------------------------------------------------------------
-- registrar_venda: grava o valor fixo por peça (método valor por peça) e zera o RF nesse método
-- ---------------------------------------------------------------
create or replace function public.registrar_venda(
  p_itens jsonb,
  p_forma_pagamento_id uuid,
  p_canal_id uuid default null,
  p_cliente_id uuid default null,
  p_desconto_pedido_centavos bigint default 0,
  p_rf numeric default 0,
  p_permitir_estoque_negativo boolean default false
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_pedido uuid;
  v_item jsonb;
  v_var record;
  v_saldo integer;
  v_fp record;
  v_canal record;
  v_cfg record;
  v_fixo bigint := 0;
  v_rf numeric := coalesce(p_rf, 0);
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'pedido sem itens'; end if;

  select * into v_fp from formas_pagamento where id = p_forma_pagamento_id;
  if not found then raise exception 'forma de pagamento inválida'; end if;
  select * into v_canal from canais_venda where id = p_canal_id;
  select * into v_cfg from configuracoes where owner_id = auth.uid();

  if v_cfg.metodo_rateio = 'valor_por_peca' then
    v_rf := 0;
    v_fixo := coalesce(
      v_cfg.valor_fixo_por_peca_centavos,
      case when v_cfg.pecas_previstas_mes > 0
           then round(despesas_fixas_mensais_centavos() / v_cfg.pecas_previstas_mes)::bigint
           else 0 end);
  end if;

  insert into pedidos (cliente_id, canal_id, forma_pagamento_id, desconto_pedido_centavos,
                       taxa_pagamento_snapshot, taxa_fixa_pagamento_snapshot_centavos,
                       taxa_canal_snapshot, comissao_snapshot, imposto_snapshot, rf_snapshot)
  values (p_cliente_id, p_canal_id, p_forma_pagamento_id, coalesce(p_desconto_pedido_centavos, 0),
          v_fp.taxa_percentual, v_fp.taxa_fixa_centavos,
          coalesce(v_canal.taxa_percentual, 0), coalesce(v_canal.comissao_percentual, 0),
          coalesce(v_cfg.aliquota_imposto_venda, 0), v_rf)
  returning id into v_pedido;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    select v.id, v.sku, v.tamanho, v.cor, p.nome,
           coalesce(p.custo_aquisicao_centavos, 0) + p.frete_rateado_centavos
             + p.embalagem_centavos + p.outros_custos_centavos as custo
      into v_var
      from produto_variantes v join produtos p on p.id = v.produto_id
     where v.id = (v_item->>'variante_id')::uuid
       for update of v;
    if not found then raise exception 'variante % não encontrada', v_item->>'variante_id'; end if;

    select saldo into v_saldo from estoque_saldos where variante_id = v_var.id;
    if not p_permitir_estoque_negativo and v_saldo < (v_item->>'quantidade')::integer then
      raise exception 'estoque insuficiente para % (saldo %)', v_var.sku, v_saldo;
    end if;

    insert into pedido_itens (pedido_id, variante_id, descricao_snapshot, quantidade,
                              preco_unitario_centavos, desconto_centavos, custo_unitario_snapshot_centavos,
                              fixo_por_peca_snapshot_centavos)
    values (v_pedido, v_var.id,
            concat_ws(' · ', v_var.nome, v_var.tamanho, v_var.cor),
            (v_item->>'quantidade')::integer,
            (v_item->>'preco_unitario_centavos')::bigint,
            coalesce((v_item->>'desconto_centavos')::bigint, 0),
            v_var.custo,
            v_fixo);

    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento)
    values (v_var.id, 'saida', -((v_item->>'quantidade')::integer), v_var.custo, v_pedido, 'Pedido');
  end loop;

  return v_pedido;
end $$;

-- ---------------------------------------------------------------
-- Permissões das funções novas: só usuária logada
-- ---------------------------------------------------------------
revoke execute on function public.despesas_fixas_mensais_centavos() from anon, public;
revoke execute on function public.salvar_produto(jsonb, jsonb) from anon, public;
revoke execute on function public.aplicar_reajuste(uuid, jsonb) from anon, public;
revoke execute on function public.importar_planilha(jsonb) from anon, public;
grant execute on function public.despesas_fixas_mensais_centavos() to authenticated;
grant execute on function public.salvar_produto(jsonb, jsonb) to authenticated;
grant execute on function public.aplicar_reajuste(uuid, jsonb) to authenticated;
grant execute on function public.importar_planilha(jsonb) to authenticated;
