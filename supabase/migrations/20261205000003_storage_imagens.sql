-- DG Gestão · Fase 2: fotos dos produtos no Supabase Storage
-- Bucket privado. Cada arquivo fica em "<uid da dona>/<arquivo>" e só a dona lê/escreve.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy dona_le_fotos on storage.objects for select to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy dona_envia_fotos on storage.objects for insert to authenticated
  with check (bucket_id = 'produtos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy dona_atualiza_fotos on storage.objects for update to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy dona_apaga_fotos on storage.objects for delete to authenticated
  using (bucket_id = 'produtos' and (storage.foldername(name))[1] = auth.uid()::text);
