-- Widget del iPhone (correr en Supabase → SQL Editor).
-- Guarda la huella (sha-256) de la clave del widget, no la clave. Con RLS y sin políticas:
-- solo la Edge Function (service role) la puede leer; desde la app nadie la ve.
create table if not exists public.widget_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.widget_tokens enable row level security;

-- Registrar una clave para tu cuenta (la cuenta con más pendientes en Mi Semana).
-- HUELLA_DE_TU_CLAVE = sha-256 en hex de la clave; la versión ya llenada está en tu archivo de secretos.
insert into public.widget_tokens (token_hash, user_id)
select 'HUELLA_DE_TU_CLAVE', user_id from public.tareas group by user_id order by count(*) desc limit 1
on conflict (token_hash) do nothing;

-- Para quitarle el acceso al widget (por ejemplo si cambias de celular): delete from public.widget_tokens;
