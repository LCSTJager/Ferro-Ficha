-- Medidas do corpo: uma linha por (dia, medida). Só o dono lê e escreve.
create table if not exists public.body_measures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  measured_on date not null default current_date,
  kind text not null check (kind in ('peso','gordura','pescoco','ombros','peito','cintura','quadril','braco','antebraco','coxa','panturrilha')),
  value numeric(6,2) not null check (value > 0 and value < 1000),
  created_at timestamptz not null default now(),
  unique (user_id, measured_on, kind)
);
create index if not exists body_measures_user_kind on public.body_measures (user_id, kind, measured_on desc);
alter table public.body_measures enable row level security;
drop policy if exists "body_measures_owner" on public.body_measures;
create policy "body_measures_owner" on public.body_measures
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
