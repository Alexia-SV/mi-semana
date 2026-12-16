-- Tus categorías (correr una vez en Supabase → SQL Editor).
-- 1) Guarda tus categorías, subcategorías y colores (los editas en Mi Semana → Ajustes).
--    Una fila por usuario; solo tu usuario la ve y la cambia.
create table if not exists public.ajustes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  categorias jsonb,
  actualizado timestamptz not null default now()
);
alter table public.ajustes enable row level security;
drop policy if exists "mis ajustes" on public.ajustes;
create policy "mis ajustes" on public.ajustes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 2) El área de un pendiente ahora puede ser cualquier categoría que crees (por ejemplo "personal" o "viaje"),
--    así que se quita cualquier regla que solo aceptara casa, uni y trabajo.
alter table public.tareas alter column area type text using area::text;
do $$
declare r record;
begin
  for r in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.tareas'::regclass and c.contype = 'c' and a.attname = 'area'
  loop
    execute format('alter table public.tareas drop constraint %I', r.conname);
  end loop;
end $$;
