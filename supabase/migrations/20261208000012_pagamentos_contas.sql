-- DG Gestão · Pagamentos de contas (08/12)
-- 1. Cada conta a pagar ganha um histórico de pagamentos (data efetiva, forma, valor, observação):
--    pagamento integral ou em partes. Correção de pagamento errado = estorno com motivo (o lançamento
--    original continua no histórico; nada é apagado).
-- 2. "Pago" e "pago em" da conta passam a ser derivados dos pagamentos por gatilho (não se grava à mão):
--    pago_centavos = pagamentos − estornos; pago_em = data do último pagamento quando quita a conta.
--    A situação (pago, parcial, a vencer, vence hoje, vencido) é calculada na tela pela data de São Paulo.
-- 3. Pagamentos seguem a regra do histórico (0011): só as funções do sistema gravam; chave de
--    idempotência com impressão digital (mesmo clique duas vezes = um pagamento).
-- 4. As contas já marcadas como pagas viram um pagamento com a data marcada (nenhum dado se perde).
-- Só acrescenta coluna, tabela, gatilhos e funções. Pode ser rodada mais de uma vez.

alter table public.contas_pagar
  add column if not exists pago_centavos bigint not null default 0 check (pago_centavos >= 0);

create table if not exists public.contas_pagamentos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  conta_id uuid not null references public.contas_pagar(id) on delete restrict,
  tipo text not null default 'pagamento' check (tipo in ('pagamento', 'estorno')),
  estorno_de uuid references public.contas_pagamentos(id) on delete restrict,
  data date not null,                                   -- data efetiva do pagamento (saída de caixa)
  valor_centavos bigint not null check (valor_centavos > 0),
  forma text check (forma in ('pix', 'boleto', 'dinheiro', 'debito', 'credito', 'transferencia', 'outro')),
  observacao text check (observacao is null or length(observacao) <= 300),
  chave uuid,
  hash_requisicao text,
  criado_em timestamptz not null default now(),
  check ((tipo = 'estorno') = (estorno_de is not null))
);
create unique index if not exists contas_pagamentos_chave on public.contas_pagamentos (owner_id, chave) where chave is not null;
create unique index if not exists contas_pagamentos_um_estorno on public.contas_pagamentos (estorno_de) where estorno_de is not null;
create index if not exists contas_pagamentos_conta on public.contas_pagamentos (conta_id);
create index if not exists contas_pagamentos_data on public.contas_pagamentos (owner_id, data);

alter table public.contas_pagamentos enable row level security;
alter table public.contas_pagamentos force row level security;
drop policy if exists dona_total on public.contas_pagamentos;
create policy dona_total on public.contas_pagamentos for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
revoke all on public.contas_pagamentos from anon;
grant select, insert, update, delete on public.contas_pagamentos to authenticated;

-- Contas já marcadas como pagas: viram um pagamento com a data marcada.
-- (Libera o histórico só dentro deste bloco, para a migration poder rodar de novo.)
do $$
begin
  perform set_config('dg.operacao', 'on', true);
  insert into public.contas_pagamentos (owner_id, conta_id, data, valor_centavos, observacao)
  select c.owner_id, c.id, c.pago_em, c.valor_centavos, 'Pagamento marcado antes do histórico de pagamentos'
    from public.contas_pagar c
   where c.pago_em is not null and c.valor_centavos > 0
     and not exists (select 1 from public.contas_pagamentos p where p.conta_id = c.id);
  perform set_config('dg.operacao', 'off', true);
end $$;

-- ---------------------------------------------------------------
-- Situação derivada: pago_centavos e pago_em sempre vêm dos pagamentos
-- ---------------------------------------------------------------
create or replace function public.derivar_pagamento_conta()
returns trigger language plpgsql set search_path = public as $$
declare
  v_pago bigint;
  v_ultima date;
begin
  if tg_op = 'INSERT' then
    new.pago_centavos := 0;
    new.pago_em := null;
    return new;
  end if;
  select coalesce(sum(case when p.tipo = 'pagamento' then p.valor_centavos else -p.valor_centavos end), 0),
         max(p.data) filter (where p.tipo = 'pagamento' and not exists (select 1 from contas_pagamentos e where e.estorno_de = p.id))
    into v_pago, v_ultima
    from contas_pagamentos p
   where p.conta_id = new.id;
  if new.valor_centavos < v_pago then
    raise exception 'o valor da conta não pode ficar menor que o já pago: estorne o pagamento antes';
  end if;
  new.pago_centavos := v_pago;
  new.pago_em := case when v_pago > 0 and v_pago >= new.valor_centavos then v_ultima end;
  return new;
end $$;

drop trigger if exists t_deriva_pagamento on public.contas_pagar;
create trigger t_deriva_pagamento before insert or update on public.contas_pagar
  for each row execute function public.derivar_pagamento_conta();

create or replace function public.recalcular_conta_paga()
returns trigger language plpgsql set search_path = public as $$
begin
  update contas_pagar set pago_centavos = pago_centavos where id = new.conta_id;
  return new;
end $$;

drop trigger if exists t_recalcula_conta on public.contas_pagamentos;
create trigger t_recalcula_conta after insert on public.contas_pagamentos
  for each row execute function public.recalcular_conta_paga();

-- Histórico protegido (mesma regra de vendas e estoque) e auditado
drop trigger if exists t_protege_historico on public.contas_pagamentos;
create trigger t_protege_historico before insert or update or delete on public.contas_pagamentos
  for each row execute function public.proteger_historico();
drop trigger if exists t_aud_contas_pagamentos on public.contas_pagamentos;
create trigger t_aud_contas_pagamentos after insert or update or delete on public.contas_pagamentos
  for each row execute function public.registrar_auditoria();

-- Recalcula as contas que já tinham pagamento (primeira execução: pago_em continua igual)
update public.contas_pagar c set pago_centavos = c.pago_centavos
 where exists (select 1 from public.contas_pagamentos p where p.conta_id = c.id);

-- ---------------------------------------------------------------
-- registrar_pagamento_conta: pagamento integral ou parcial, idempotente pela chave.
-- Recusa valor maior que o que falta, data no futuro (fuso de São Paulo) e chave repetida com dados diferentes.
-- ---------------------------------------------------------------
create or replace function public.registrar_pagamento_conta(
  p_chave uuid, p_conta_id uuid, p_data date, p_valor_centavos bigint, p_forma text, p_observacao text default null
) returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_conta contas_pagar%rowtype;
  v_hash text := md5(concat_ws('|', p_conta_id, p_data, p_valor_centavos, p_forma, coalesce(trim(p_observacao), '')));
  v_existente record;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if p_chave is null then raise exception 'chave da operação ausente'; end if;
  select * into v_conta from contas_pagar where id = p_conta_id for update;
  if not found then raise exception 'conta não encontrada'; end if;
  select id, hash_requisicao into v_existente from contas_pagamentos where chave = p_chave;
  if found then
    if v_existente.hash_requisicao is distinct from v_hash then
      raise exception 'esta operação já foi usada com outros dados: abra o pagamento de novo';
    end if;
    return v_existente.id;
  end if;
  if p_valor_centavos is null or p_valor_centavos <= 0 then raise exception 'informe um valor maior que zero'; end if;
  if p_data is null or p_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'a data do pagamento não pode ser no futuro';
  end if;
  if p_valor_centavos > v_conta.valor_centavos - v_conta.pago_centavos then
    raise exception 'o valor passa do que falta pagar nesta conta';
  end if;
  perform set_config('dg.operacao', 'on', true);  -- libera a escrita no histórico (ver proteger_historico)
  insert into contas_pagamentos (conta_id, data, valor_centavos, forma, observacao, chave, hash_requisicao)
  values (p_conta_id, p_data, p_valor_centavos, nullif(p_forma, ''), nullif(trim(p_observacao), ''), p_chave, v_hash)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------
-- estornar_pagamento_conta: corrige um pagamento lançado errado sem apagar nada.
-- O estorno anula o pagamento na mesma data (o dinheiro não saiu); um pagamento só pode ser estornado uma vez.
-- ---------------------------------------------------------------
create or replace function public.estornar_pagamento_conta(p_pagamento_id uuid, p_motivo text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_p contas_pagamentos%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'não autenticado'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'informe o motivo do estorno'; end if;
  select * into v_p from contas_pagamentos where id = p_pagamento_id;
  if not found then raise exception 'pagamento não encontrado'; end if;
  perform 1 from contas_pagar where id = v_p.conta_id for update;
  if v_p.tipo <> 'pagamento' then raise exception 'só um pagamento pode ser estornado'; end if;
  if exists (select 1 from contas_pagamentos where estorno_de = v_p.id) then raise exception 'este pagamento já foi estornado'; end if;
  perform set_config('dg.operacao', 'on', true);
  insert into contas_pagamentos (conta_id, tipo, estorno_de, data, valor_centavos, forma, observacao)
  values (v_p.conta_id, 'estorno', v_p.id, v_p.data, v_p.valor_centavos, v_p.forma, left(trim(p_motivo), 300))
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.derivar_pagamento_conta() from public, anon, authenticated;
revoke execute on function public.recalcular_conta_paga() from public, anon, authenticated;
revoke execute on function public.registrar_pagamento_conta(uuid, uuid, date, bigint, text, text) from public, anon;
revoke execute on function public.estornar_pagamento_conta(uuid, text) from public, anon;
grant execute on function public.registrar_pagamento_conta(uuid, uuid, date, bigint, text, text) to authenticated;
grant execute on function public.estornar_pagamento_conta(uuid, text) to authenticated;
