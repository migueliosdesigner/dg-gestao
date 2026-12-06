-- DG Gestão · Auditoria de segurança (06/12)
-- 1. Histórico protegido: vendas, itens, pagamentos, devoluções e movimentos de estoque só são
--    gravados, alterados ou apagados pelas funções do sistema. Antes, uma chamada direta à API com a
--    sessão da dona (ou um script malicioso no navegador) podia apagar um pedido ou mudar o custo
--    e o preço de uma venda antiga sem passar por nenhuma regra.
-- 2. Idempotência estrita: repetir a mesma chave com itens ou valores diferentes é recusado
--    (antes devolvia o pedido antigo em silêncio e a venda nova parecia gravada).
-- 3. Cada item guarda o preço de tabela do momento, para conferir vendas com preço alterado no PDV.
-- 4. Funções antigas de venda sem chave deixam de ser chamáveis pelo app.
-- 5. Auditoria de configurações, metas e variantes; índices para os próximos meses.
-- Só acrescenta colunas, índices, gatilhos e funções. Nenhum dado existente é alterado ou apagado.

alter table public.pedidos add column if not exists hash_requisicao text;
alter table public.devolucoes add column if not exists hash_requisicao text;
alter table public.pedido_itens add column if not exists preco_tabela_snapshot_centavos bigint
  check (preco_tabela_snapshot_centavos is null or preco_tabela_snapshot_centavos >= 0);

-- ---------------------------------------------------------------
-- proteger_historico: recusa escrita direta nas tabelas do histórico.
-- As funções do sistema ligam 'dg.operacao' só durante a própria transação; a API (PostgREST)
-- não tem como ligar essa configuração.
-- Exceção: o "on delete set null" de cliente, canal ou forma de pagamento apagados (só zera o vínculo).
-- ---------------------------------------------------------------
create or replace function public.proteger_historico()
returns trigger language plpgsql set search_path = public as $$
declare
  v_mudou text[];
begin
  if current_setting('dg.operacao', true) = 'on' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key) into v_mudou
      from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value;
    if v_mudou is null then return new; end if;
    if v_mudou <@ array['cliente_id','canal_id','forma_pagamento_id','pedido_id']
       and not exists (select 1 from jsonb_each(to_jsonb(new)) n where n.key = any(v_mudou) and n.value <> 'null'::jsonb) then
      return new;
    end if;
  end if;
  raise exception 'o histórico de vendas e estoque não pode ser alterado diretamente (% em %): use as telas do sistema', lower(tg_op), tg_table_name;
end $$;

do $$
declare t text;
begin
  foreach t in array array['pedidos','pedido_itens','pedido_pagamentos','movimentacoes_estoque','devolucoes','devolucao_itens'] loop
    execute format('drop trigger if exists t_protege_historico on public.%I', t);
    execute format('create trigger t_protege_historico before insert or update or delete on public.%I for each row execute function public.proteger_historico()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Funções do sistema (mesmas regras de antes + liberação do histórico; venda e devolução
-- também conferem a impressão digital da chave e a venda guarda o preço de tabela)
-- ---------------------------------------------------------------
create or replace function public.registrar_venda_completa(
  p_chave uuid,
  p_itens jsonb,
  p_pagamentos jsonb,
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
  v_pag jsonb;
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
  v_valor bigint;
  v_parcelas integer;
  v_receita bigint := 0;
  v_total bigint;
  v_soma_pag bigint := 0;
  v_taxa_pond numeric := 0;
  v_taxa_fixa bigint := 0;
  v_maior bigint := -1;
  v_forma_principal uuid;
  v_vale bigint;
  v_desc_pedido bigint := coalesce(p_desconto_pedido_centavos, 0);
  v_hash text;
  v_hash_salvo text;
  v_numero bigint;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da venda ausente'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_chave::text, 0));
  -- Impressão digital do pedido: a mesma chave só pode repetir exatamente os mesmos dados
  v_hash := md5(jsonb_build_object('i', p_itens, 'p', p_pagamentos, 'c', p_canal_id, 'cl', p_cliente_id,
                                   'd', v_desc_pedido, 'n', coalesce(p_permitir_estoque_negativo, false),
                                   'o', nullif(trim(p_observacoes), ''))::text);
  select id, hash_requisicao, numero into v_pedido, v_hash_salvo, v_numero from pedidos where chave_idempotencia = p_chave;
  if found then
    if v_hash_salvo is not null and v_hash_salvo <> v_hash then
      raise exception 'esta venda já foi registrada como pedido nº % com outros itens ou valores. Confira o pedido antes de vender de novo', v_numero;
    end if;
    return v_pedido;
  end if;

  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)

  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'pedido sem itens'; end if;
  if v_desc_pedido < 0 then raise exception 'desconto do pedido não pode ser negativo'; end if;

  if p_canal_id is not null then
    select * into v_canal from canais_venda where id = p_canal_id;
    if not found then raise exception 'canal de venda inválido'; end if;
    if not v_canal.ativo then raise exception 'o canal % está inativo', v_canal.nome; end if;
    v_taxa_canal := v_canal.taxa_percentual;
    v_comissao := v_canal.comissao_percentual;
  end if;
  select * into v_cfg from configuracoes where owner_id = auth.uid();

  -- Rateio das despesas fixas, com a mesma regra de registrar_venda e do motor (docs/FORMULAS.md)
  v_fixas := despesas_fixas_mensais_centavos();
  if v_cfg.metodo_rateio = 'valor_por_peca' then
    v_fixo := coalesce(
      v_cfg.valor_fixo_por_peca_centavos,
      case when v_cfg.pecas_previstas_mes > 0 then round(v_fixas / v_cfg.pecas_previstas_mes)::bigint else 0 end);
  elsif coalesce(v_cfg.faturamento_referencia_centavos, 0) > 0 then
    v_rf := round(v_fixas / v_cfg.faturamento_referencia_centavos, 6);
    if v_rf >= 1 then v_rf := 0.999999; end if;
  end if;

  insert into pedidos (cliente_id, canal_id, desconto_pedido_centavos, taxa_canal_snapshot, comissao_snapshot,
                       imposto_snapshot, rf_snapshot, observacoes, chave_idempotencia, hash_requisicao)
  values (p_cliente_id, p_canal_id, v_desc_pedido, v_taxa_canal, v_comissao,
          coalesce(v_cfg.aliquota_imposto_venda, 0), v_rf, nullif(trim(p_observacoes), ''), p_chave, v_hash)
  returning id into v_pedido;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_item->>'quantidade')::integer;
    v_preco := (v_item->>'preco_unitario_centavos')::bigint;
    v_desc := coalesce((v_item->>'desconto_centavos')::bigint, 0);
    if v_qtd is null or v_qtd <= 0 then raise exception 'quantidade inválida'; end if;
    if v_preco is null or v_preco < 0 then raise exception 'preço inválido'; end if;
    if v_desc < 0 or v_desc > v_qtd * v_preco then raise exception 'desconto do item maior que o valor do item'; end if;

    select v.id, v.sku, v.tamanho, v.cor, v.ativo, p.nome, p.preco_praticado_centavos as preco_tabela,
           coalesce(p.custo_aquisicao_centavos, 0) + p.frete_rateado_centavos
             + p.embalagem_centavos + p.outros_custos_centavos as custo
      into v_var
      from produto_variantes v join produtos p on p.id = v.produto_id
     where v.id = (v_item->>'variante_id')::uuid
       for update of v;
    if not found then raise exception 'variante % não encontrada', v_item->>'variante_id'; end if;
    if not v_var.ativo then raise exception 'a variante % está inativa', v_var.sku; end if;

    select saldo into v_saldo from estoque_saldos where variante_id = v_var.id;
    if not p_permitir_estoque_negativo and v_saldo < v_qtd then
      raise exception 'estoque insuficiente para % (saldo %)', v_var.sku, v_saldo;
    end if;

    insert into pedido_itens (pedido_id, variante_id, descricao_snapshot, quantidade,
                              preco_unitario_centavos, desconto_centavos, custo_unitario_snapshot_centavos,
                              fixo_por_peca_snapshot_centavos, preco_tabela_snapshot_centavos)
    values (v_pedido, v_var.id, concat_ws(' · ', v_var.nome, v_var.tamanho, v_var.cor),
            v_qtd, v_preco, v_desc, v_var.custo, v_fixo, v_var.preco_tabela);

    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento)
    values (v_var.id, 'saida', -v_qtd, v_var.custo, v_pedido, 'Pedido');

    v_receita := v_receita + v_qtd * v_preco - v_desc;
  end loop;

  if v_desc_pedido > v_receita then raise exception 'desconto do pedido maior que o total dos itens'; end if;
  v_total := v_receita - v_desc_pedido;
  -- Venda de valor zero (brinde, desconto total) não tem pagamento; qualquer outra precisa ter
  if v_total > 0 and jsonb_array_length(coalesce(p_pagamentos, '[]'::jsonb)) = 0 then raise exception 'informe como a cliente pagou'; end if;

  for v_pag in select * from jsonb_array_elements(coalesce(p_pagamentos, '[]'::jsonb)) loop
    v_valor := (v_pag->>'valor_centavos')::bigint;
    v_parcelas := coalesce((v_pag->>'parcelas')::integer, 1);
    if v_valor is null or v_valor <= 0 then raise exception 'valor de pagamento inválido'; end if;
    if v_parcelas < 1 or v_parcelas > 24 then raise exception 'parcelas inválidas'; end if;

    if v_pag ? 'devolucao_id' and nullif(v_pag->>'devolucao_id', '') is not null then
      perform 1 from devolucoes where id = (v_pag->>'devolucao_id')::uuid and destino = 'vale' for update;
      if not found then raise exception 'vale-troca não encontrado'; end if;
      v_vale := saldo_vale((v_pag->>'devolucao_id')::uuid);
      if v_valor > v_vale then raise exception 'o vale-troca só tem % centavos de saldo', v_vale; end if;
      insert into pedido_pagamentos (pedido_id, devolucao_id, valor_centavos, forma_nome_snapshot)
      values (v_pedido, (v_pag->>'devolucao_id')::uuid, v_valor, 'Vale-troca');
    else
      select * into v_fp from formas_pagamento where id = (v_pag->>'forma_pagamento_id')::uuid;
      if not found then raise exception 'forma de pagamento inválida'; end if;
      if not v_fp.ativa then raise exception 'a forma de pagamento % está inativa', v_fp.nome; end if;
      insert into pedido_pagamentos (pedido_id, forma_pagamento_id, valor_centavos, parcelas, taxa_snapshot, taxa_fixa_snapshot_centavos, forma_nome_snapshot)
      values (v_pedido, v_fp.id, v_valor, v_parcelas, v_fp.taxa_percentual, v_fp.taxa_fixa_centavos, v_fp.nome);
      v_taxa_pond := v_taxa_pond + v_valor * v_fp.taxa_percentual;
      v_taxa_fixa := v_taxa_fixa + v_fp.taxa_fixa_centavos;
      if v_valor > v_maior then v_maior := v_valor; v_forma_principal := v_fp.id; end if;
    end if;
    v_soma_pag := v_soma_pag + v_valor;
  end loop;

  if v_soma_pag <> v_total then
    raise exception 'os pagamentos somam % centavos, mas o pedido é de % centavos', v_soma_pag, v_total;
  end if;

  update pedidos
     set forma_pagamento_id = v_forma_principal,
         taxa_pagamento_snapshot = case when v_total > 0 then round(v_taxa_pond / v_total, 6) else 0 end,
         taxa_fixa_pagamento_snapshot_centavos = v_taxa_fixa
   where id = v_pedido;
  return v_pedido;
end $$;

create or replace function public.registrar_devolucao(
  p_chave uuid,
  p_pedido_id uuid,
  p_itens jsonb,
  p_tipo text,
  p_destino text,
  p_forma_pagamento_id uuid default null,
  p_motivo text default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_dev uuid;
  v_ped record;
  v_bruto_total numeric;
  v_it jsonb;
  v_pi record;
  v_qtd integer;
  v_ja integer;
  v_liq numeric;
  v_valor bigint;
  v_total bigint := 0;
  v_volta boolean;
  v_num bigint;
  v_hash text;
  v_hash_salvo text;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da devolução ausente'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_chave::text, 1));
  v_hash := md5(jsonb_build_object('pe', p_pedido_id, 'i', p_itens, 't', p_tipo, 'de', p_destino,
                                   'f', p_forma_pagamento_id, 'm', nullif(trim(p_motivo), ''))::text);
  select id, hash_requisicao, numero into v_dev, v_hash_salvo, v_num from devolucoes where chave_idempotencia = p_chave;
  if found then
    if v_hash_salvo is not null and v_hash_salvo <> v_hash then
      raise exception 'esta devolução já foi registrada (nº %) com outras peças ou valores. Confira antes de registrar de novo', v_num;
    end if;
    return v_dev;
  end if;
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)

  if p_tipo not in ('devolucao','troca') then raise exception 'tipo inválido'; end if;
  if p_destino not in ('reembolso','vale') then raise exception 'destino inválido'; end if;
  if p_destino = 'reembolso' and p_forma_pagamento_id is null then raise exception 'informe como o dinheiro volta para a cliente'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'escolha ao menos uma peça'; end if;

  select * into v_ped from pedidos where id = p_pedido_id for update;
  if not found then raise exception 'pedido não encontrado'; end if;
  if v_ped.status <> 'concluido' then raise exception 'só dá para devolver peças de um pedido concluído'; end if;
  if p_forma_pagamento_id is not null then
    perform 1 from formas_pagamento where id = p_forma_pagamento_id;
    if not found then raise exception 'forma de pagamento inválida'; end if;
  end if;

  select sum(quantidade * preco_unitario_centavos - desconto_centavos) into v_bruto_total from pedido_itens where pedido_id = p_pedido_id;

  insert into devolucoes (pedido_id, tipo, destino, forma_pagamento_id, valor_centavos, motivo, chave_idempotencia, hash_requisicao)
  values (p_pedido_id, p_tipo, p_destino, case when p_destino = 'reembolso' then p_forma_pagamento_id end, 0, nullif(trim(p_motivo), ''), p_chave, v_hash)
  returning id, numero into v_dev, v_num;

  for v_it in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (v_it->>'quantidade')::integer;
    v_volta := coalesce((v_it->>'voltou_estoque')::boolean, true);
    if v_qtd is null or v_qtd <= 0 then raise exception 'quantidade inválida'; end if;
    select * into v_pi from pedido_itens where id = (v_it->>'pedido_item_id')::uuid and pedido_id = p_pedido_id;
    if not found then raise exception 'peça não pertence a este pedido'; end if;
    select coalesce(sum(di.quantidade), 0) into v_ja from devolucao_itens di where di.pedido_item_id = v_pi.id;
    if v_ja + v_qtd > v_pi.quantidade then
      raise exception 'de % só restam % peça(s) para devolver', v_pi.descricao_snapshot, v_pi.quantidade - v_ja;
    end if;

    v_liq := v_pi.quantidade * v_pi.preco_unitario_centavos - v_pi.desconto_centavos;
    if v_bruto_total > 0 then v_liq := v_liq - v_ped.desconto_pedido_centavos * v_liq / v_bruto_total; end if;
    v_valor := round(v_liq * v_qtd / v_pi.quantidade)::bigint;
    if v_valor < 0 then v_valor := 0; end if;

    insert into devolucao_itens (devolucao_id, pedido_item_id, quantidade, voltou_estoque, valor_centavos)
    values (v_dev, v_pi.id, v_qtd, v_volta, v_valor);
    if v_volta then
      insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento, observacao)
      values (v_pi.variante_id, 'devolucao', v_qtd, v_pi.custo_unitario_snapshot_centavos, p_pedido_id,
              case when p_tipo = 'troca' then 'Troca #' else 'Devolução #' end || v_num, nullif(trim(p_motivo), ''));
    end if;
    v_total := v_total + v_valor;
  end loop;

  update devolucoes set valor_centavos = v_total where id = v_dev;
  return v_dev;
end $$;

create or replace function public.cancelar_pedido(p_pedido_id uuid, p_motivo text default null)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_status text;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)
  select status into v_status from pedidos where id = p_pedido_id for update;
  if not found then raise exception 'pedido não encontrado'; end if;
  if v_status = 'cancelado' then raise exception 'este pedido já foi cancelado'; end if;
  if exists (select 1 from devolucoes where pedido_id = p_pedido_id) then
    raise exception 'este pedido já tem devolução ou troca registrada: registre a devolução das outras peças em vez de cancelar';
  end if;

  update pedidos
     set status = 'cancelado',
         observacoes = concat_ws(E'\n', observacoes, 'Cancelado: ' || coalesce(nullif(trim(p_motivo), ''), 'sem motivo informado'))
   where id = p_pedido_id;

  insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento, observacao)
  select m.variante_id, 'devolucao', -m.quantidade, m.custo_unitario_centavos, p_pedido_id, 'Cancelamento', nullif(trim(p_motivo), '')
    from movimentacoes_estoque m
   where m.pedido_id = p_pedido_id and m.tipo = 'saida';
end $$;

create or replace function public.ajustar_estoque(p_variante_id uuid, p_saldo_contado integer, p_observacao text default null)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_saldo integer;
  v_dif integer;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)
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
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)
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
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)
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


-- Vendas sem chave (versões antigas) não ficam mais disponíveis para o app: toda venda passa por
-- registrar_venda_completa, que é idempotente.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('registrar_venda', 'registrar_venda_unica') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  -- Funções de gatilho nunca são chamadas pela API
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Auditoria: mudanças de taxas/configurações, metas e variantes também ficam registradas
-- ---------------------------------------------------------------
-- Mesma função de antes, agora também para tabelas sem coluna "id" (configuracoes usa owner_id)
create or replace function public.registrar_auditoria()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_linha jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.auditoria (owner_id, tabela, registro_id, acao, antes, depois)
  values (
    (v_linha->>'owner_id')::uuid,
    tg_table_name,
    coalesce(v_linha->>'id', v_linha->>'owner_id')::uuid,
    lower(tg_op),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;
revoke execute on function public.registrar_auditoria() from public, anon, authenticated;

drop trigger if exists t_aud_configuracoes on public.configuracoes;
create trigger t_aud_configuracoes after insert or update or delete on public.configuracoes
  for each row execute function public.registrar_auditoria();
drop trigger if exists t_aud_metas on public.metas;
create trigger t_aud_metas after insert or update or delete on public.metas
  for each row execute function public.registrar_auditoria();
drop trigger if exists t_aud_variantes on public.produto_variantes;
create trigger t_aud_variantes after insert or update or delete on public.produto_variantes
  for each row execute function public.registrar_auditoria();
drop trigger if exists t_aud_pagamentos on public.pedido_pagamentos;
create trigger t_aud_pagamentos after insert or update or delete on public.pedido_pagamentos
  for each row execute function public.registrar_auditoria();

-- ---------------------------------------------------------------
-- Índices para o volume dos próximos meses (dashboard, ficha da cliente, curva ABC, auditoria)
-- ---------------------------------------------------------------
create index if not exists pedido_itens_variante on public.pedido_itens (variante_id);
create index if not exists pedidos_cliente on public.pedidos (cliente_id) where cliente_id is not null;
create index if not exists devolucao_itens_devolucao on public.devolucao_itens (devolucao_id);
create index if not exists auditoria_dona_data on public.auditoria (owner_id, criado_em desc);
create index if not exists contas_pagar_competencia on public.contas_pagar (owner_id, competencia);

-- ---------------------------------------------------------------
-- conferir_integridade: conferência automática mostrada nos alertas do Início.
-- Só lê (security invoker, RLS da dona). Cada linha: o que conferiu e quantos casos achou.
-- ---------------------------------------------------------------
create or replace function public.conferir_integridade()
returns table (codigo text, quantidade integer, valor_centavos bigint)
language sql stable security invoker set search_path = public as $$
  -- Peças com saldo negativo no sistema (venda sem estoque ou contagem a fazer)
  select 'estoque_negativo', count(*)::integer, 0::bigint
    from estoque_saldos where saldo < 0
  union all
  -- Pedidos concluídos cujos pagamentos não fecham com o total (não deveria existir)
  select 'pagamento_divergente', count(*)::integer, coalesce(sum(abs(t.total - t.pago)), 0)::bigint
    from (
      select p.id,
             (select coalesce(sum(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos), 0) from pedido_itens i where i.pedido_id = p.id) - p.desconto_pedido_centavos as total,
             (select coalesce(sum(pp.valor_centavos), 0) from pedido_pagamentos pp where pp.pedido_id = p.id) as pago
        from pedidos p where p.status = 'concluido'
    ) t
   where t.total <> t.pago and t.total > 0
  union all
  -- Peças vendidas abaixo do custo nos últimos 30 dias
  select 'abaixo_do_custo', count(*)::integer, coalesce(sum(i.quantidade * i.custo_unitario_snapshot_centavos - (i.quantidade * i.preco_unitario_centavos - i.desconto_centavos)), 0)::bigint
    from pedido_itens i join pedidos p on p.id = i.pedido_id
   where p.status = 'concluido' and p.data >= now() - interval '30 days'
     and i.quantidade * i.preco_unitario_centavos - i.desconto_centavos < i.quantidade * i.custo_unitario_snapshot_centavos
  union all
  -- Peças vendidas por preço diferente do de tabela nos últimos 30 dias (preço digitado no PDV)
  select 'preco_alterado', count(*)::integer, coalesce(sum(i.quantidade * (i.preco_tabela_snapshot_centavos - i.preco_unitario_centavos)), 0)::bigint
    from pedido_itens i join pedidos p on p.id = i.pedido_id
   where p.status = 'concluido' and p.data >= now() - interval '30 days'
     and i.preco_tabela_snapshot_centavos is not null and i.preco_unitario_centavos <> i.preco_tabela_snapshot_centavos;
$$;
revoke execute on function public.conferir_integridade() from public, anon;
grant execute on function public.conferir_integridade() to authenticated;
