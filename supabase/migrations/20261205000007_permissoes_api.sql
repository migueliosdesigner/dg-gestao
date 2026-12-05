-- Projetos Supabase novos (desde 30/05/2026) não dão mais acesso automático às tabelas do schema public
-- para anon/authenticated: sem isso, a usuária logada recebe "permission denied" em tudo.
-- Quem limita o que cada uma vê continua sendo o RLS (owner_id = auth.uid()); anon segue sem acesso.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tabelas e sequências criadas depois (próximas migrations) já nascem com o mesmo acesso.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- Anônimo: nenhum acesso a tabelas.
revoke all on all tables in schema public from anon;
