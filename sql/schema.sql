-- ============================================================================
-- Ferro & Ficha — schema do banco de dados (Supabase / Postgres)
--
-- Como usar: cole este arquivo inteiro no SQL Editor do seu projeto Supabase
-- (painel do Supabase > SQL Editor > New query) e clique em "Run".
--
-- Decisão de modelagem: gyms, workouts e sessions são tabelas de verdade,
-- relacionadas e protegidas por RLS. Já o conteúdo aninhado que é sempre
-- lido/escrito em bloco — a lista de exercícios de uma ficha, e a lista de
-- exercícios/séries de uma sessão — fica em colunas jsonb. Isso evita um
-- excesso de tabelas de junção para dados que nunca são consultados
-- separadamente, sem abrir mão de índices, chaves estrangeiras e segurança
-- por linha nas entidades principais.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- ACADEMIAS
-- ---------------------------------------------------------------------------
create table if not exists gyms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  city text,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- TREINOS (FICHAS)
-- exercises: [{ id, name, muscleGroup, notes, plannedSets:[{reps,weight}] }]
-- ---------------------------------------------------------------------------
create table if not exists workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Push',
  description text,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- SESSÕES REALIZADAS
-- exercises: [{ exerciseId, name, muscleGroup, completed, plannedSummary,
--               sets:[{setNumber,weight,reps,notes}] }]
-- ---------------------------------------------------------------------------
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid references workouts(id) on delete set null,
  workout_name text not null,
  gym_id uuid references gyms(id) on delete set null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  duration_sec int not null default 0,
  overall_rating int,
  energy_level int,
  feeling text,
  notes text,
  total_volume numeric not null default 0,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- ÍNDICES
-- ---------------------------------------------------------------------------
create index if not exists idx_gyms_user on gyms(user_id);
create index if not exists idx_workouts_user on workouts(user_id);
create index if not exists idx_sessions_user on sessions(user_id);
create index if not exists idx_sessions_start on sessions(start_time desc);

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- Cada usuário só enxerga e altera as próprias linhas.
-- ---------------------------------------------------------------------------
alter table gyms enable row level security;
alter table workouts enable row level security;
alter table sessions enable row level security;

drop policy if exists "gyms_owner" on gyms;
create policy "gyms_owner" on gyms
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workouts_owner" on workouts;
create policy "workouts_owner" on workouts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sessions_owner" on sessions;
create policy "sessions_owner" on sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
