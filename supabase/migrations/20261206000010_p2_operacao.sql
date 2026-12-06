-- DG Gestão · P2: pagamento misto, trocas e devoluções, contas a pagar, fechamento de caixa e ficha da cliente.
-- Só cria tabelas, colunas e funções novas. Nada existente é apagado; pedidos antigos ganham
-- a linha de pagamento equivalente (uma forma, valor total), calculada dos snapshots gravados.

-- ---------------------------------------------------------------
-- Clientes: o que ajuda a vender de novo
-- ---------------------------------------------------------------
alter table public.clientes
  add column if not exists tamanhos text,
  add column if not exists preferencias text,
  add column if not exists aceita_mensagens boolean not null default true;

-- ---------------------------------------------------------------
-- Pagamentos do pedido (uma ou várias formas, ou vale-troca)
-- ---------------------------------------------------------------
create table public.devolucoes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  numero bigint generated always as identity,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  data timestamptz not null default now(),
  tipo text not null check (tipo in ('devolucao','troca')),
  -- reembolso: o dinheiro volta para a cliente; vale: fica como crédito para outra compra
  destino text not null check (destino in ('reembolso','vale')),
  forma_pagamento_id uuid references public.formas_pagamento(id) on delete set null,
  valor_centavos bigint not null check (valor_centavos >= 0),
  motivo text,
  chave_idempotencia uuid,
  criado_em timestamptz not null default now(),
  check (destino = 'vale' or forma_pagamento_id is not null)
);
create unique index devolucoes_chave_unica on public.devolucoes (owner_id, chave_idempotencia) where chave_idempotencia is not null;
create index devolucoes_pedido on public.devolucoes (pedido_id);
create index devolucoes_data on public.devolucoes (owner_id, data);

create table public.devolucao_itens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  devolucao_id uuid not null references public.devolucoes(id) on delete cascade,
  pedido_item_id uuid not null references public.pedido_itens(id) on delete cascade,
  quantidade integer not null check (quantidade > 0),
  voltou_estoque boolean not null default true,
  valor_centavos bigint not null check (valor_centavos >= 0)
);
create index devolucao_itens_item on public.devolucao_itens (pedido_item_id);

create table public.pedido_pagamentos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  forma_pagamento_id uuid references public.formas_pagamento(id) on delete set null,
  devolucao_id uuid references public.devolucoes(id) on delete restrict,   -- vale-troca usado
  valor_centavos bigint not null check (valor_centavos > 0),
  parcelas smallint not null default 1 check (parcelas between 1 and 24),
  taxa_snapshot numeric(7,6) not null default 0,
  taxa_fixa_snapshot_centavos bigint not null default 0,
  forma_nome_snapshot text,
  check (num_nonnulls(forma_pagamento_id, devolucao_id) <= 1)
);
create index pedido_pagamentos_pedido on public.pedido_pagamentos (pedido_id);
create index pedido_pagamentos_devolucao on public.pedido_pagamentos (devolucao_id) where devolucao_id is not null;

-- Pedidos antigos: uma linha com a forma do pedido e o total pago (Σ itens − desconto do pedido)
insert into public.pedido_pagamentos (owner_id, pedido_id, forma_pagamento_id, valor_centavos, taxa_snapshot, taxa_fixa_snapshot_centavos, forma_nome_snapshot)
select p.owner_id, p.id, p.forma_pagamento_id, t.total, p.taxa_pagamento_snapshot, p.taxa_fixa_pagamento_snapshot_centavos, f.nome
  from public.pedidos p
  join lateral (
    select sum(i.quantidade * i.preco_unitario_centavos - i.desconto_centavos) - p.desconto_pedido_centavos as total
      from public.pedido_itens i where i.pedido_id = p.id
  ) t on true
  left join public.formas_pagamento f on f.id = p.forma_pagamento_id
 where t.total > 0
   and not exists (select 1 from public.pedido_pagamentos x where x.pedido_id = p.id);

-- ---------------------------------------------------------------
-- Contas a pagar: cada mês de uma despesa vira uma conta, com vencimento e "paga em"
-- ---------------------------------------------------------------
alter table public.despesas
  add column if not exists dia_vencimento smallint check (dia_vencimento between 1 and 31);

create table public.contas_pagar (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  despesa_id uuid references public.despesas(id) on delete set null,
  descricao text not null,
  categoria_id uuid references public.categorias(id) on delete set null,
  valor_centavos bigint not null check (valor_centavos >= 0),
  competencia date not null check (extract(day from competencia) = 1),   -- mês a que a conta se refere
  vencimento date not null,
  pago_em date,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- A mesma despesa nunca gera duas contas no mesmo mês
create unique index contas_pagar_despesa_mes on public.contas_pagar (despesa_id, competencia) where despesa_id is not null;
create index contas_pagar_vencimento on public.contas_pagar (owner_id, vencimento);

-- ---------------------------------------------------------------
-- Fechamento de caixa do dia
-- ---------------------------------------------------------------
create table public.fechamentos_caixa (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  abertura_centavos bigint not null default 0 check (abertura_centavos >= 0),          -- troco que já estava na gaveta
  retiradas_centavos bigint not null default 0 check (retiradas_centavos >= 0),        -- sangrias, pagamentos em dinheiro
  esperado_dinheiro_centavos bigint not null,
  contado_dinheiro_centavos bigint not null check (contado_dinheiro_centavos >= 0),
  diferenca_centavos bigint generated always as (contado_dinheiro_centavos - esperado_dinheiro_centavos) stored,
  resumo jsonb not null default '{}'::jsonb,     -- totais por forma no momento do fechamento
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (owner_id, dia)
);

-- ---------------------------------------------------------------
-- RLS, grants e gatilhos
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['devolucoes','devolucao_itens','pedido_pagamentos','contas_pagar','fechamentos_caixa'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy dona_total on public.%I for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;

create trigger t_upd_contas_pagar before update on public.contas_pagar for each row execute function public.tocar_atualizado_em();
create trigger t_upd_fechamentos before update on public.fechamentos_caixa for each row execute function public.tocar_atualizado_em();
create trigger t_aud_devolucoes after insert or update or delete on public.devolucoes for each row execute function public.registrar_auditoria();
create trigger t_aud_contas_pagar after insert or update or delete on public.contas_pagar for each row execute function public.registrar_auditoria();
create trigger t_aud_fechamentos after insert or update or delete on public.fechamentos_caixa for each row execute function public.registrar_auditoria();

-- ---------------------------------------------------------------
-- Saldo de um vale-troca: valor da devolução − o que já foi usado em compras
-- ---------------------------------------------------------------
create or replace function public.saldo_vale(p_devolucao_id uuid)
returns bigint language sql stable security invoker set search_path = public as $$
  select d.valor_centavos - coalesce((select sum(pp.valor_centavos) from pedido_pagamentos pp
                                       join pedidos p on p.id = pp.pedido_id
                                      where pp.devolucao_id = d.id and p.status <> 'cancelado'), 0)
    from devolucoes d where d.id = p_devolucao_id and d.destino = 'vale';
$$;

-- ---------------------------------------------------------------
-- registrar_venda_completa: venda com uma ou várias formas de pagamento (e vale-troca), idempotente.
-- p_pagamentos: [{"forma_pagamento_id": "...", "valor_centavos": 10000, "parcelas": 1}
--              | {"devolucao_id": "...", "valor_centavos": 5000}]
-- A soma dos pagamentos precisa ser igual ao total do pedido (troco não entra: é dinheiro que volta).
-- A taxa do pedido é a média das taxas ponderada pelo valor de cada pagamento; as taxas fixas somam.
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
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da venda ausente'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_chave::text, 0));
  select id into v_pedido from pedidos where chave_idempotencia = p_chave;
  if found then return v_pedido; end if;

  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'pedido sem itens'; end if;
  if jsonb_array_length(coalesce(p_pagamentos, '[]'::jsonb)) = 0 then raise exception 'informe como a cliente pagou'; end if;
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
                       imposto_snapshot, rf_snapshot, observacoes, chave_idempotencia)
  values (p_cliente_id, p_canal_id, v_desc_pedido, v_taxa_canal, v_comissao,
          coalesce(v_cfg.aliquota_imposto_venda, 0), v_rf, nullif(trim(p_observacoes), ''), p_chave)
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
  v_total := v_receita - v_desc_pedido;

  for v_pag in select * from jsonb_array_elements(p_pagamentos) loop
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

-- ---------------------------------------------------------------
-- registrar_devolucao: devolve itens de um pedido concluído (todo ou parte), idempotente.
-- p_itens: [{"pedido_item_id": "...", "quantidade": 1, "voltou_estoque": true}]
-- Valor de cada item = receita líquida do item no pedido (já com a parte do desconto do pedido)
-- × quantidade devolvida ÷ quantidade vendida. Peça que volta ao estoque gera movimento "devolucao".
-- ---------------------------------------------------------------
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
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da devolução ausente'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_chave::text, 1));
  select id into v_dev from devolucoes where chave_idempotencia = p_chave;
  if found then return v_dev; end if;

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

  insert into devolucoes (pedido_id, tipo, destino, forma_pagamento_id, valor_centavos, motivo, chave_idempotencia)
  values (p_pedido_id, p_tipo, p_destino, case when p_destino = 'reembolso' then p_forma_pagamento_id end, 0, nullif(trim(p_motivo), ''), p_chave)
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

-- ---------------------------------------------------------------
-- gerar_contas_do_mes: cria as contas do mês a partir das despesas ativas, sem duplicar.
-- Mensal: todo mês; trimestral: a cada 3 meses desde o mês de início; anual: no mês de início;
-- semanal: valor × 52 ÷ 12 no mês; única: no mês da data. Nada antes do mês de início.
-- ---------------------------------------------------------------
create or replace function public.gerar_contas_do_mes(p_mes date)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  v_mes date := date_trunc('month', p_mes)::date;
  v_fim date := (date_trunc('month', p_mes) + interval '1 month - 1 day')::date;
  v_d record;
  v_inicio date;
  v_meses integer;
  v_valor bigint;
  v_dia integer;
  v_n integer := 0;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  for v_d in select * from despesas where ativa loop
    v_inicio := date_trunc('month', v_d.data_referencia)::date;
    if v_mes < v_inicio then continue; end if;
    v_meses := (extract(year from v_mes) - extract(year from v_inicio))::integer * 12
             + (extract(month from v_mes) - extract(month from v_inicio))::integer;
    v_valor := case v_d.periodicidade
      when 'mensal' then v_d.valor_centavos
      when 'semanal' then round(v_d.valor_centavos * 52.0 / 12)::bigint
      when 'trimestral' then case when v_meses % 3 = 0 then v_d.valor_centavos end
      when 'anual' then case when v_meses % 12 = 0 then v_d.valor_centavos end
      when 'unica' then case when v_meses = 0 then v_d.valor_centavos end
    end;
    if v_valor is null then continue; end if;
    v_dia := least(coalesce(v_d.dia_vencimento, extract(day from v_d.data_referencia)::integer), extract(day from v_fim)::integer);
    insert into contas_pagar (despesa_id, descricao, categoria_id, valor_centavos, competencia, vencimento)
    values (v_d.id, v_d.descricao, v_d.categoria_id, v_valor, v_mes, make_date(extract(year from v_mes)::integer, extract(month from v_mes)::integer, v_dia))
    on conflict (despesa_id, competencia) where despesa_id is not null do nothing;
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

-- ---------------------------------------------------------------
-- cancelar_pedido: igual ao da fase 3, mas recusa pedido com devolução
-- (o estoque dessas peças já voltou; cancelar devolveria de novo).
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

revoke execute on function public.saldo_vale(uuid) from anon, public;
revoke execute on function public.registrar_venda_completa(uuid, jsonb, jsonb, uuid, uuid, bigint, boolean, text) from anon, public;
revoke execute on function public.registrar_devolucao(uuid, uuid, jsonb, text, text, uuid, text) from anon, public;
revoke execute on function public.gerar_contas_do_mes(date) from anon, public;
grant execute on function public.saldo_vale(uuid) to authenticated;
grant execute on function public.registrar_venda_completa(uuid, jsonb, jsonb, uuid, uuid, bigint, boolean, text) to authenticated;
grant execute on function public.registrar_devolucao(uuid, uuid, jsonb, text, text, uuid, text) to authenticated;
grant execute on function public.gerar_contas_do_mes(date) to authenticated;
