# Backup e restauração

## O que existe
- **Supabase plano Free**: não tem backup que você consiga baixar ou restaurar (backups diários de 7 dias só a partir do plano Pro). Limites do Free: 500 MB de banco, 1 GB de fotos, projeto pausa após 7 dias sem uso. Conferir sempre em https://supabase.com/pricing e no painel (Settings → Usage).
- **Backup diário pelo GitHub** (`.github/workflows/backup.yml`): todo dia às 03:00 (São Paulo) gera um arquivo cifrado com o banco inteiro do schema `public` (`pg_dump`), a lista de usuários (id e e-mail) e todas as fotos do bucket `produtos`. Fica 30 dias em GitHub → Actions → "Backup diário" → artefato. Também roda na hora pelo botão **Run workflow**.
- **Planilha** (`/api/planilha`, botão de exportar): cópia legível dos dados, não serve para restaurar o sistema.

## Configurar (uma vez)
Em GitHub → repositório → Settings → Secrets and variables → Actions, crie:
| Segredo | Onde pegar |
|---|---|
| `SUPABASE_DB_URL` | Supabase → **Connect** → *Session pooler* (URI com a senha do banco) |
| `SUPABASE_URL` | o mesmo `NEXT_PUBLIC_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → *secret key* |
| `BACKUP_SENHA` | uma senha longa só sua. **Guarde fora do GitHub**: sem ela o backup não abre |

Depois: Actions → "Backup diário" → **Run workflow** e confira se terminou verde.

## Restaurar (projeto novo ou o mesmo projeto vazio)
1. Baixe o artefato e decifre: `gpg -d dg-gestao-AAAA-MM-DD.tar.gz.gpg > b.tar.gz && tar -xzf b.tar.gz`.
2. Recrie a usuária no Supabase (Authentication → Add user) **com o mesmo id** de `backup/usuarios.csv`, ou peça ao suporte. Todas as tabelas apontam para esse id.
3. Banco vazio (projeto novo, sem rodar as migrations):
   `pg_restore -d "<URI do Session pooler>" --no-owner --no-privileges backup/banco-public.dump`
   (o aviso "schema public already exists" é normal). Estrutura, funções, regras de segurança e dados voltam juntos.
4. Fotos: envie a pasta `backup/fotos` de volta ao bucket `produtos` mantendo os caminhos (Supabase → Storage → Upload, pasta por pasta, ou `supabase storage cp -r`).
5. Teste: entre no sistema, confira número de pedidos, saldo de algumas peças e uma foto.

Restaurar só os dados por cima de um banco que já tem as migrations: rode o `pg_restore --data-only` com
`PGOPTIONS="-c dg.operacao=on"`, porque o histórico de vendas e estoque recusa escrita direta sem essa liberação.

Restauração testada em 06/12/2026 num Postgres local: dump → banco novo → mesmos pedidos, itens, saldos e gatilhos de proteção.
