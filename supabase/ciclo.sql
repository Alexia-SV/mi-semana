-- Tu ciclo (correr una vez en Supabase → SQL Editor).
-- Una fila por día que registraste: regla, manchado, pastilla de emergencia, cómo te sentiste,
-- síntomas y una nota. Los días sin nada no se guardan. Solo tu usuario ve y cambia sus filas.
create table if not exists public.ciclo (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dia date not null,
  regla boolean not null default false,
  manchado boolean not null default false,
  pastilla boolean not null default false,
  animo text check (animo in ('feliz', 'tranqui', 'meh', 'sensible', 'cansada')),
  sintomas text[] not null default '{}',
  nota text,
  actualizado timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.ciclo enable row level security;
drop policy if exists "mi ciclo" on public.ciclo;
create policy "mi ciclo" on public.ciclo
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Para que un cambio en el celular se vea al momento en la compu (como con los pendientes).
alter publication supabase_realtime add table public.ciclo;
