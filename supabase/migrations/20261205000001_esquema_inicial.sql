-- DG Gestão · esquema inicial
-- Dinheiro em centavos (bigint). Percentuais em decimal (numeric(7,6): 0.080000 = 8%).
-- Usuária única: toda linha tem owner_id e RLS owner_id = auth.uid().


-- ---------------------------------------------------------------
-- Utilitários
-- ---------------------------------------------------------------
create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- ---------------------------------------------------------------
-- Configurações da loja (1 linha por dona)
-- ---------------------------------------------------------------
create table public.configuracoes (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nome_loja text not null default 'Dany Gontijo Concept',
  faturamento_referencia_centavos bigint not null default 0 check (faturamento_referencia_centavos >= 0),
  fonte_faturamento text not null default 'informado' check (fonte_faturamento in ('informado','vendas_reais')),
  metodo_rateio text not null default 'percentual' check (metodo_rateio in ('percentual','valor_por_peca')),
  pecas_previstas_mes integer check (pecas_previstas_mes > 0),
  margem_padrao numeric(7,6) not null default 0.200000 check (margem_padrao >= 0 and margem_padrao < 1),
  tolerancia_margem numeric(7,6) not null default 0.050000 check (tolerancia_margem >= 0 and tolerancia_margem < 1),
  aliquota_imposto_venda numeric(7,6) not null default 0 check (aliquota_imposto_venda >= 0 and aliquota_imposto_venda < 1),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------
create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('produto','despesa','tarefa')),
  nome text not null,
  cor text,                                   -- hex, usado em tarefas e gráficos
  unique (owner_id, tipo, nome)
);

create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  codigo text,
  nome text not null,
  nome_fantasia text,
  documento text,                             -- CPF/CNPJ
  contato text, telefone text, email text,
  endereco text, cidade text, uf char(2),
  prazo_pagamento_dias integer,
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  codigo text,
  nome text not null,
  documento text, telefone text, email text, instagram text,
  endereco text, cidade text, uf char(2),
  data_nascimento date,
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Despesas fixas e taxas variáveis
-- ---------------------------------------------------------------
create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  descricao text not null,
  categoria_id uuid references public.categorias(id) on delete set null,
  valor_centavos bigint not null check (valor_centavos >= 0),
  periodicidade text not null check (periodicidade in ('mensal','semanal','trimestral','anual','unica')),
  tipo text not null default 'fixa' check (tipo in ('fixa','variavel')),
  data_referencia date not null default current_date,
  ativa boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Formas de pagamento e canais de venda carregam taxas % (e opcionalmente fixa por transação)
create table public.formas_pagamento (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,                         -- PIX, Débito, Crédito 1x, Crédito 3x, Dinheiro...
  taxa_percentual numeric(7,6) not null default 0 check (taxa_percentual >= 0 and taxa_percentual < 1),
  taxa_fixa_centavos bigint not null default 0 check (taxa_fixa_centavos >= 0),
  padrao_precificacao boolean not null default false,   -- usada no preço sugerido
  ativa boolean not null default true,
  unique (owner_id, nome)
);

create table public.canais_venda (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,                         -- Loja física, WhatsApp, Instagram, Marketplace...
  taxa_percentual numeric(7,6) not null default 0 check (taxa_percentual >= 0 and taxa_percentual < 1),
  comissao_percentual numeric(7,6) not null default 0 check (comissao_percentual >= 0 and comissao_percentual < 1),
  padrao_precificacao boolean not null default false,
  ativo boolean not null default true,
  unique (owner_id, nome)
);

-- ---------------------------------------------------------------
-- Produtos (peça) e variantes (tamanho/cor = unidade de estoque)
-- ---------------------------------------------------------------
create table public.produtos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sku text not null,
  nome text not null,
  categoria_id uuid references public.categorias(id) on delete set null,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  colecao text,
  imagem_url text,
  custo_aquisicao_centavos bigint check (custo_aquisicao_centavos >= 0),
  frete_rateado_centavos bigint not null default 0 check (frete_rateado_centavos >= 0),
  embalagem_centavos bigint not null default 0 check (embalagem_centavos >= 0),
  outros_custos_centavos bigint not null default 0 check (outros_custos_centavos >= 0),
  margem_desejada numeric(7,6) check (margem_desejada >= 0 and margem_desejada < 1), -- null = padrão da loja
  preco_praticado_centavos bigint check (preco_praticado_centavos >= 0),
  ativo boolean not null default true,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (owner_id, sku)
);

create table public.produto_variantes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  produto_id uuid not null references public.produtos(id) on delete cascade,
  sku text not null,
  tamanho text,
  cor text,
  estoque_minimo integer not null default 0 check (estoque_minimo >= 0),
  ativo boolean not null default true,
  unique (owner_id, sku)
);

-- Histórico de custos e preços (nunca apagado)
create table public.historico_precos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  produto_id uuid not null references public.produtos(id) on delete cascade,
  campo text not null check (campo in ('custo_aquisicao','frete','embalagem','outros_custos','preco_praticado','margem_desejada')),
  valor_anterior_centavos bigint,
  valor_novo_centavos bigint,
  margem_anterior numeric(7,6),
  margem_nova numeric(7,6),
  motivo text,                                -- 'edição', 'reajuste em lote', 'importação', 'recálculo aprovado'
  evento_recalculo_id uuid,
  criado_em timestamptz not null default now()
);

create table public.eventos_recalculo (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  origem text not null,                       -- 'despesa', 'forma_pagamento', 'canal', 'configuracao', 'produto', 'fornecedor'
  origem_id uuid,
  descricao text not null,
  relatorio jsonb not null default '[]'::jsonb, -- [{produto_id, sugerido_antes, sugerido_depois, dif_pct, status_antes, status_depois}]
  aprovados uuid[] not null default '{}',
  criado_em timestamptz not null default now()
);

alter table public.historico_precos
  add constraint historico_evento_fk foreign key (evento_recalculo_id)
  references public.eventos_recalculo(id) on delete set null;

-- ---------------------------------------------------------------
-- Estoque
-- ---------------------------------------------------------------
create table public.movimentacoes_estoque (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  variante_id uuid not null references public.produto_variantes(id) on delete restrict,
  tipo text not null check (tipo in ('entrada','saida','ajuste','devolucao')),
  quantidade integer not null check (quantidade <> 0), -- entrada/devolução > 0, saída < 0, ajuste ±
  custo_unitario_centavos bigint check (custo_unitario_centavos >= 0),
  documento text,
  pedido_id uuid,
  observacao text,
  data timestamptz not null default now(),
  check (
    (tipo in ('entrada','devolucao') and quantidade > 0) or
    (tipo = 'saida' and quantidade < 0) or
    (tipo = 'ajuste')
  )
);

create view public.estoque_saldos with (security_invoker = true) as
select v.id as variante_id, v.owner_id, v.produto_id, v.sku, v.tamanho, v.cor, v.estoque_minimo,
       coalesce(sum(m.quantidade), 0)::integer as saldo,
       (coalesce(sum(m.quantidade), 0) <= v.estoque_minimo) as abaixo_minimo
from public.produto_variantes v
left join public.movimentacoes_estoque m on m.variante_id = v.id
group by v.id;

-- ---------------------------------------------------------------
-- Pedidos / PDV (com snapshot)
-- ---------------------------------------------------------------
create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  numero bigint generated always as identity,
  cliente_id uuid references public.clientes(id) on delete set null,
  canal_id uuid references public.canais_venda(id) on delete set null,
  forma_pagamento_id uuid references public.formas_pagamento(id) on delete set null,
  data timestamptz not null default now(),
  status text not null default 'concluido' check (status in ('rascunho','concluido','cancelado')),
  desconto_pedido_centavos bigint not null default 0 check (desconto_pedido_centavos >= 0),
  -- snapshot das taxas no momento
  taxa_pagamento_snapshot numeric(7,6) not null default 0,
  taxa_fixa_pagamento_snapshot_centavos bigint not null default 0,
  taxa_canal_snapshot numeric(7,6) not null default 0,
  comissao_snapshot numeric(7,6) not null default 0,
  imposto_snapshot numeric(7,6) not null default 0,
  rf_snapshot numeric(7,6) not null default 0,
  observacoes text,
  criado_em timestamptz not null default now()
);

create table public.pedido_itens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pedido_id uuid not null references public.pedidos(id) on delete cascade,
  variante_id uuid not null references public.produto_variantes(id) on delete restrict,
  descricao_snapshot text not null,           -- nome + tamanho/cor no momento
  quantidade integer not null check (quantidade > 0),
  preco_unitario_centavos bigint not null check (preco_unitario_centavos >= 0),
  desconto_centavos bigint not null default 0 check (desconto_centavos >= 0),
  custo_unitario_snapshot_centavos bigint not null check (custo_unitario_snapshot_centavos >= 0)
);

alter table public.movimentacoes_estoque
  add constraint mov_pedido_fk foreign key (pedido_id) references public.pedidos(id) on delete set null;

-- ---------------------------------------------------------------
-- Tarefas (calendário colorido)
-- ---------------------------------------------------------------
create table public.tarefas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo text not null,
  descricao text,
  categoria_id uuid references public.categorias(id) on delete set null,  -- define a cor
  inicio timestamptz not null,
  fim timestamptz,
  dia_inteiro boolean not null default true,
  prioridade text not null default 'media' check (prioridade in ('baixa','media','alta')),
  status text not null default 'a_fazer' check (status in ('a_fazer','fazendo','feito')),
  recorrencia text check (recorrencia in ('diaria','semanal','mensal')),
  origem text,                                -- 'manual' ou 'alerta:estoque', 'alerta:margem'...
  origem_id uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);

-- ---------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------
create table public.auditoria (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tabela text not null,
  registro_id uuid,
  acao text not null check (acao in ('insert','update','delete')),
  antes jsonb,
  depois jsonb,
  criado_em timestamptz not null default now()
);

create or replace function public.registrar_auditoria()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.auditoria (owner_id, tabela, registro_id, acao, antes, depois)
  values (
    coalesce(new.owner_id, old.owner_id),
    tg_table_name,
    coalesce(new.id, old.id),
    lower(tg_op),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------
create index on public.produtos (owner_id, categoria_id);
create index on public.produtos (owner_id, fornecedor_id);
create index on public.produto_variantes (produto_id);
create index on public.movimentacoes_estoque (variante_id, data);
create index on public.pedidos (owner_id, data);
create index on public.pedido_itens (pedido_id);
create index on public.historico_precos (produto_id, criado_em);
create index on public.tarefas (owner_id, inicio);
create index on public.despesas (owner_id, ativa);

-- ---------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------
create trigger t_upd_configuracoes before update on public.configuracoes for each row execute function public.tocar_atualizado_em();
create trigger t_upd_fornecedores  before update on public.fornecedores  for each row execute function public.tocar_atualizado_em();
create trigger t_upd_clientes      before update on public.clientes      for each row execute function public.tocar_atualizado_em();
create trigger t_upd_despesas      before update on public.despesas      for each row execute function public.tocar_atualizado_em();
create trigger t_upd_produtos      before update on public.produtos      for each row execute function public.tocar_atualizado_em();
create trigger t_upd_tarefas       before update on public.tarefas       for each row execute function public.tocar_atualizado_em();

create trigger t_aud_produtos   after insert or update or delete on public.produtos         for each row execute function public.registrar_auditoria();
create trigger t_aud_despesas   after insert or update or delete on public.despesas         for each row execute function public.registrar_auditoria();
create trigger t_aud_formas     after insert or update or delete on public.formas_pagamento for each row execute function public.registrar_auditoria();
create trigger t_aud_canais     after insert or update or delete on public.canais_venda     for each row execute function public.registrar_auditoria();
create trigger t_aud_pedidos    after insert or update or delete on public.pedidos          for each row execute function public.registrar_auditoria();

-- ---------------------------------------------------------------
-- Venda atômica: grava pedido + itens (com snapshot) + baixa de estoque
-- p_itens: [{"variante_id": "...", "quantidade": 1, "preco_unitario_centavos": 4990, "desconto_centavos": 0}]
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
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) = 0 then raise exception 'pedido sem itens'; end if;

  select * into v_fp from formas_pagamento where id = p_forma_pagamento_id;
  if not found then raise exception 'forma de pagamento inválida'; end if;
  select * into v_canal from canais_venda where id = p_canal_id;
  select * into v_cfg from configuracoes where owner_id = auth.uid();

  insert into pedidos (cliente_id, canal_id, forma_pagamento_id, desconto_pedido_centavos,
                       taxa_pagamento_snapshot, taxa_fixa_pagamento_snapshot_centavos,
                       taxa_canal_snapshot, comissao_snapshot, imposto_snapshot, rf_snapshot)
  values (p_cliente_id, p_canal_id, p_forma_pagamento_id, coalesce(p_desconto_pedido_centavos, 0),
          v_fp.taxa_percentual, v_fp.taxa_fixa_centavos,
          coalesce(v_canal.taxa_percentual, 0), coalesce(v_canal.comissao_percentual, 0),
          coalesce(v_cfg.aliquota_imposto_venda, 0), coalesce(p_rf, 0))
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
                              preco_unitario_centavos, desconto_centavos, custo_unitario_snapshot_centavos)
    values (v_pedido, v_var.id,
            concat_ws(' · ', v_var.nome, v_var.tamanho, v_var.cor),
            (v_item->>'quantidade')::integer,
            (v_item->>'preco_unitario_centavos')::bigint,
            coalesce((v_item->>'desconto_centavos')::bigint, 0),
            v_var.custo);

    insert into movimentacoes_estoque (variante_id, tipo, quantidade, custo_unitario_centavos, pedido_id, documento)
    values (v_var.id, 'saida', -((v_item->>'quantidade')::integer), v_var.custo, v_pedido, 'Pedido');
  end loop;

  return v_pedido;
end $$;

-- ---------------------------------------------------------------
-- Row Level Security: só a dona vê e altera os próprios dados
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'configuracoes','categorias','fornecedores','clientes','despesas','formas_pagamento',
    'canais_venda','produtos','produto_variantes','historico_precos','eventos_recalculo',
    'movimentacoes_estoque','pedidos','pedido_itens','tarefas'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format($p$create policy dona_total on public.%I
                     for all to authenticated
                     using (owner_id = auth.uid())
                     with check (owner_id = auth.uid())$p$, t);
  end loop;
end $$;

-- Auditoria: a dona só lê; escrita acontece apenas pelo trigger
alter table public.auditoria enable row level security;
create policy dona_le_auditoria on public.auditoria for select to authenticated using (owner_id = auth.uid());

-- Ninguém anônimo acessa nada
revoke all on all tables in schema public from anon;
revoke execute on function public.registrar_venda(jsonb, uuid, uuid, uuid, bigint, numeric, boolean) from anon, public;
grant execute on function public.registrar_venda(jsonb, uuid, uuid, uuid, bigint, numeric, boolean) to authenticated;
