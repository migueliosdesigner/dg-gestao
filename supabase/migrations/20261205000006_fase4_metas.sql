-- DG Gestão · Fase 4: metas do mês (dashboard e aba Metas da planilha)

create table public.metas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),          -- primeiro dia do mês
  faturamento_centavos bigint not null check (faturamento_centavos >= 0),
  pecas integer check (pecas is null or pecas >= 0),
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (owner_id, mes)
);

alter table public.metas enable row level security;
alter table public.metas force row level security;
create policy dona_total on public.metas
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
revoke all on public.metas from anon;

create trigger t_upd_metas before update on public.metas for each row execute function public.tocar_atualizado_em();
