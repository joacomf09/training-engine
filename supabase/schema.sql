-- FORZA · copias privadas y versionadas en Supabase (Postgres). Opcional: la app funciona sin esto.
-- Cada subida es una fila nueva (versionado). Nadie sobrescribe una copia existente.
-- Row Level Security: cada cuenta ve y crea solo sus propias copias.
-- Aplicar una vez en el proyecto (SQL Editor de Supabase). No contiene datos ni secretos.

create table if not exists public.backups (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at    timestamptz not null default now(),
  app_version   text not null,
  schema_version int not null,
  device        text,
  events_count  int not null check (events_count >= 0),
  sets_count    int not null check (sets_count >= 0),
  photos        boolean not null default false,
  payload       jsonb not null,
  constraint payload_es_forza check ((payload->>'app' = 'training-engine' and jsonb_typeof(payload->'events') = 'array') is true),
  constraint payload_tamano check (pg_column_size(payload) < 5000000)
);
create index if not exists backups_user_created on public.backups (user_id, created_at desc);

alter table public.backups enable row level security;
alter table public.backups force row level security;

-- Leer: solo las propias.
drop policy if exists backups_select_own on public.backups;
create policy backups_select_own on public.backups for select to authenticated using (user_id = (select auth.uid()));
-- Crear: solo a nombre propio.
drop policy if exists backups_insert_own on public.backups;
create policy backups_insert_own on public.backups for insert to authenticated with check (user_id = (select auth.uid()));
-- Borrar: solo las propias (para que el usuario pueda eliminar su nube). Sin UPDATE: las copias no se editan.
drop policy if exists backups_delete_own on public.backups;
create policy backups_delete_own on public.backups for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.backups from public, anon, authenticated;
grant select, insert, delete on public.backups to authenticated;
