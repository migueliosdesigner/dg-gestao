-- DG Gestão · P1: várias fotos por peça
-- imagem_url continua sendo a foto principal (a primeira da lista), usada em todo o sistema.
-- fotos guarda a lista completa, na ordem escolhida. Só acrescenta; nada é alterado.

alter table public.produtos add column if not exists fotos text[] not null default '{}';

-- Peças antigas com foto passam a ter a lista com essa foto
update public.produtos set fotos = array[imagem_url]
 where imagem_url is not null and imagem_url <> '' and cardinality(fotos) = 0;

alter table public.produtos drop constraint if exists produtos_fotos_limite;
alter table public.produtos add constraint produtos_fotos_limite check (cardinality(fotos) <= 8);
