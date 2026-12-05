-- DG Gestão · Fase 2: marca quando um relatório de reajuste foi revisado
-- Relatório pendente = revisado_em nulo. Aprovar preços ou dispensar o relatório preenche a data.

alter table public.eventos_recalculo add column revisado_em timestamptz;
comment on column public.eventos_recalculo.revisado_em is
  'Quando a proprietária aprovou preços deste relatório ou o dispensou. null = pendente.';
create index on public.eventos_recalculo (owner_id) where revisado_em is null;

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
     set aprovados = (select array_agg(distinct x) from unnest(aprovados || v_ids) as x),
         revisado_em = now()
   where id = p_evento_id;

  perform set_config('dg.motivo', '', true);
  perform set_config('dg.evento_id', '', true);
  return array_length(v_ids, 1);
end $$;

revoke execute on function public.aplicar_reajuste(uuid, jsonb) from anon, public;
grant execute on function public.aplicar_reajuste(uuid, jsonb) to authenticated;
