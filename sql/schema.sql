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
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workouts_owner" on workouts;
create policy "workouts_owner" on workouts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sessions_owner" on sessions;
create policy "sessions_owner" on sessions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- FICHAS COMPARTILHADAS (link de compartilhamento)
-- Guarda uma cópia da ficha (sem histórico, sem cargas) identificada por um
-- código aleatório. Quem tem o código lê a ficha pela função abaixo; a tabela
-- em si só é visível para o dono.
-- ---------------------------------------------------------------------------
create table if not exists shared_workouts (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workout_id uuid not null references workouts(id) on delete cascade,
  name text not null,
  category text,
  description text,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workout_id)
);

alter table shared_workouts enable row level security;

create policy "shared_select_own" on shared_workouts for select to authenticated using (auth.uid() = user_id);
create policy "shared_insert_own" on shared_workouts for insert to authenticated with check (auth.uid() = user_id);
create policy "shared_update_own" on shared_workouts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "shared_delete_own" on shared_workouts for delete to authenticated using (auth.uid() = user_id);

create or replace function get_shared_workout(p_code text)
returns table (name text, category text, description text, exercises jsonb)
language sql
security definer
set search_path = public
as $$
  select s.name, s.category, s.description, s.exercises
  from public.shared_workouts s
  where s.code = p_code
$$;

revoke all on function get_shared_workout(text) from public, anon;
grant execute on function get_shared_workout(text) to authenticated;

-- ---------------------------------------------------------------------------
-- GRÁFICOS PERSONALIZADOS (criador de gráficos da aba Estatísticas)
-- config: { title, metric, groupBy, type, period, muscle, exercise, color }
-- ---------------------------------------------------------------------------
create table if not exists user_charts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  config jsonb not null,
  created_at timestamptz not null default now()
);

alter table user_charts enable row level security;

create policy "charts_select_own" on user_charts for select to authenticated using (auth.uid() = user_id);
create policy "charts_insert_own" on user_charts for insert to authenticated with check (auth.uid() = user_id);
create policy "charts_update_own" on user_charts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "charts_delete_own" on user_charts for delete to authenticated using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- REDE SOCIAL: perfis, seguidores e fotos
-- Perfil é opt-in: só existe quando a pessoa cria. Estatísticas e PRs são
-- calculados no servidor (refresh_my_stats) e ficam fora do alcance de escrita
-- do cliente (privilégios por coluna).
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text check (char_length(bio) <= 160),
  avatar_url text,
  featured_exercises text[] not null default '{}' check (cardinality(featured_exercises) <= 3),
  sessions_count int not null default 0,
  total_volume numeric not null default 0,
  last_session_at timestamptz,
  prs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table profiles enable row level security;
create policy "profiles_select_authenticated" on profiles for select to authenticated using (true);
create policy "profiles_insert_own" on profiles for insert to authenticated with check (auth.uid() = user_id);
create policy "profiles_update_own" on profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "profiles_delete_own" on profiles for delete to authenticated using (auth.uid() = user_id);
revoke all on profiles from anon, authenticated;
grant select on profiles to authenticated;
grant insert (username, display_name, bio, avatar_url, featured_exercises) on profiles to authenticated;
grant update (display_name, bio, avatar_url, featured_exercises, updated_at) on profiles to authenticated;
grant delete on profiles to authenticated;

create table if not exists follows (
  follower_id uuid not null default auth.uid() references profiles(user_id) on delete cascade,
  followee_id uuid not null references profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
alter table follows enable row level security;
create policy "follows_select_involved" on follows for select to authenticated using (auth.uid() in (follower_id, followee_id));
create policy "follows_insert_own" on follows for insert to authenticated with check (auth.uid() = follower_id);
create policy "follows_delete_own" on follows for delete to authenticated using (auth.uid() = follower_id);
revoke all on follows from anon, authenticated;
grant select, insert, delete on follows to authenticated;

create or replace function user_exercise_maxes(p_user uuid)
returns table (name text, kg numeric)
language sql stable security definer set search_path = public as $$
  select max(ex->>'name') as name, max((st->>'weight')::numeric) as kg
  from public.sessions s,
       jsonb_array_elements(s.exercises) ex,
       jsonb_array_elements(coalesce(ex->'sets', '[]'::jsonb)) st
  where s.user_id = p_user
    and coalesce(ex->>'name', '') <> ''
    and (st->>'weight') ~ '^[0-9]+(\.[0-9]+)?$'
    and (st->>'weight')::numeric > 0
  group by lower(ex->>'name')
$$;
revoke all on function user_exercise_maxes(uuid) from public, anon, authenticated;

create or replace function refresh_my_stats()
returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  fe text[];
  v_prs jsonb;
begin
  if uid is null then return; end if;
  select featured_exercises into fe from public.profiles where user_id = uid;
  if not found then return; end if;

  if coalesce(cardinality(fe), 0) > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('name', m.name, 'kg', m.kg) order by f.ord), '[]'::jsonb)
      into v_prs
      from unnest(fe) with ordinality as f(fname, ord)
      join public.user_exercise_maxes(uid) m on lower(m.name) = lower(f.fname);
  else
    select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'kg', t.kg) order by t.kg desc), '[]'::jsonb)
      into v_prs
      from (select name, kg from public.user_exercise_maxes(uid) order by kg desc limit 3) t;
  end if;

  update public.profiles p set
    prs = v_prs,
    sessions_count = (select count(*) from public.sessions where user_id = uid),
    total_volume = coalesce((select sum(total_volume) from public.sessions where user_id = uid), 0),
    last_session_at = (select max(start_time) from public.sessions where user_id = uid)
  where p.user_id = uid;
end $$;
revoke all on function refresh_my_stats() from public, anon;
grant execute on function refresh_my_stats() to authenticated;

create or replace function profile_social(p_user uuid)
returns table (followers bigint, following bigint, i_follow boolean)
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.follows where followee_id = p_user),
         (select count(*) from public.follows where follower_id = p_user),
         exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = p_user)
$$;
revoke all on function profile_social(uuid) from public, anon;
grant execute on function profile_social(uuid) to authenticated;

drop function if exists search_profiles(text);
create or replace function search_profiles(p_query text)
returns table (user_id uuid, username text, display_name text, avatar_url text, card_colors text[])
language sql stable set search_path = public as $$
  select p.user_id, p.username, p.display_name, p.avatar_url, p.card_colors
  from public.profiles p
  where length(trim(p_query)) >= 2
    and p.user_id <> auth.uid()
    and (strpos(lower(p.username), lower(trim(p_query))) > 0
      or strpos(lower(p.display_name), lower(trim(p_query))) > 0)
  order by p.username
  limit 20
$$;
revoke all on function search_profiles(text) from public, anon;
grant execute on function search_profiles(text) to authenticated;

-- Lista de seguidores / seguindo de qualquer perfil (como no Instagram).
-- p_kind: 'followers' (quem segue p_user) ou 'following' (quem p_user segue).
-- Só devolve perfis (já visíveis a qualquer pessoa logada); limite de 200.
drop function if exists follow_list(uuid, text);
create or replace function follow_list(p_user uuid, p_kind text)
returns table (user_id uuid, username text, display_name text, avatar_url text, prs jsonb, last_session_at timestamptz, i_follow boolean, is_me boolean, card_colors text[])
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, p.display_name, p.avatar_url, p.prs, p.last_session_at,
         exists (select 1 from public.follows x where x.follower_id = auth.uid() and x.followee_id = p.user_id),
         p.user_id = auth.uid(), p.card_colors
  from public.follows f
  join public.profiles p on p.user_id = case when p_kind = 'followers' then f.follower_id else f.followee_id end
  where case when p_kind = 'followers' then f.followee_id else f.follower_id end = p_user
    and p_kind in ('followers', 'following')
    and auth.uid() is not null
  order by f.created_at desc
  limit 200
$$;
revoke all on function follow_list(uuid, text) from public, anon;
grant execute on function follow_list(uuid, text) to authenticated;

-- fotos de perfil: bucket público para leitura, escrita só na própria pasta
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
create policy "avatars_select_own" on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_insert_own" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_update_own" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_delete_own" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- PROFESSOR / ALUNO
-- Status de professor: concedido SÓ por quem administra o banco (não há política
-- de escrita em teacher_profiles). Para conceder, no SQL Editor:
--   insert into teacher_profiles (user_id) select id from auth.users where email = 'professor@exemplo.com';
-- Para revogar:
--   delete from teacher_profiles where user_id = (select id from auth.users where email = 'professor@exemplo.com');
-- O acesso do professor aos dados do aluno NÃO é por política de RLS (isso misturaria
-- dados de alunos nas consultas normais do app): é por funções explícitas abaixo,
-- e só existe com vínculo aceito pelo aluno.
-- ---------------------------------------------------------------------------
create table if not exists teacher_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table teacher_profiles enable row level security;
create policy "teacher_select_own" on teacher_profiles for select to authenticated using (user_id = auth.uid());
revoke all on teacher_profiles from anon, authenticated;
grant select on teacher_profiles to authenticated;

create table if not exists coaching (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (teacher_id, student_id),
  check (teacher_id <> student_id)
);
alter table coaching enable row level security;
create policy "coaching_select_involved" on coaching for select to authenticated using (auth.uid() in (teacher_id, student_id));
create policy "coaching_invite_by_teacher" on coaching for insert to authenticated
  with check (teacher_id = auth.uid() and status = 'pending' and exists (select 1 from teacher_profiles t where t.user_id = auth.uid()));
create policy "coaching_accept_by_student" on coaching for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid() and status = 'active');
create policy "coaching_delete_involved" on coaching for delete to authenticated using (auth.uid() in (teacher_id, student_id));
revoke all on coaching from anon, authenticated;
grant select, delete on coaching to authenticated;
grant insert (teacher_id, student_id) on coaching to authenticated;
grant update (status, accepted_at) on coaching to authenticated;

create or replace function is_coach_of(p_student uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.coaching c
    join public.teacher_profiles t on t.user_id = c.teacher_id
    where c.teacher_id = auth.uid() and c.student_id = p_student and c.status = 'active'
  )
$$;
revoke all on function is_coach_of(uuid) from public, anon;
grant execute on function is_coach_of(uuid) to authenticated;

alter table workouts add column if not exists coach_id uuid references auth.users(id) on delete set null;
create or replace function workouts_guard_coach()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and new.user_id = auth.uid() then new.coach_id := null; end if;
  else
    new.coach_id := old.coach_id;
  end if;
  return new;
end $$;
create trigger workouts_guard_coach_trg before insert or update on workouts
  for each row execute function workouts_guard_coach();

create or replace function can_see_session(p_session uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.sessions s
    where s.id = p_session and (s.user_id = auth.uid() or public.is_coach_of(s.user_id))
  )
$$;
revoke all on function can_see_session(uuid) from public, anon;
grant execute on function can_see_session(uuid) to authenticated;

create table if not exists session_comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists session_comments_session_idx on session_comments (session_id, created_at);
alter table session_comments enable row level security;
create policy "comments_select_visible_session" on session_comments for select to authenticated using (can_see_session(session_id));
create policy "comments_insert_visible_session" on session_comments for insert to authenticated with check (author_id = auth.uid() and can_see_session(session_id));
create policy "comments_delete_author_or_owner" on session_comments for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from sessions s where s.id = session_comments.session_id and s.user_id = auth.uid()));
revoke all on session_comments from anon, authenticated;
grant select, delete on session_comments to authenticated;
grant insert (session_id, body) on session_comments to authenticated;

create or replace function coach_student_sessions(p_student uuid, p_limit int default 60)
returns setof sessions
language sql stable security definer set search_path = public as $$
  select * from public.sessions
  where user_id = p_student and public.is_coach_of(p_student)
  order by start_time desc
  limit least(greatest(coalesce(p_limit, 60), 1), 200)
$$;

create or replace function coach_student_workouts(p_student uuid)
returns setof workouts
language sql stable security definer set search_path = public as $$
  select * from public.workouts
  where user_id = p_student and public.is_coach_of(p_student)
  order by created_at desc
$$;

create or replace function coach_send_workout(p_student uuid, p_name text, p_category text, p_description text, p_exercises jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_coach_of(p_student) then
    raise exception 'Sem vínculo ativo com este aluno' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) = 0 or char_length(p_name) > 120 then
    raise exception 'Nome da ficha inválido';
  end if;
  if p_exercises is null or jsonb_typeof(p_exercises) <> 'array' or jsonb_array_length(p_exercises) > 60 then
    raise exception 'Lista de exercícios inválida';
  end if;
  if exists (select 1 from jsonb_array_elements(p_exercises) e where jsonb_typeof(e) <> 'object' or coalesce(e->>'name', '') = '') then
    raise exception 'Exercício inválido na ficha';
  end if;
  insert into public.workouts (user_id, name, category, description, exercises, coach_id)
  values (p_student, trim(p_name), coalesce(nullif(trim(p_category), ''), 'Personalizada'), left(coalesce(p_description, ''), 300), p_exercises, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function coach_delete_workout(p_workout uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  delete from public.workouts w where w.id = p_workout and public.is_coach_of(w.user_id);
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

revoke all on function coach_student_sessions(uuid, int), coach_student_workouts(uuid),
  coach_send_workout(uuid, text, text, text, jsonb), coach_delete_workout(uuid) from public, anon;
grant execute on function coach_student_sessions(uuid, int), coach_student_workouts(uuid),
  coach_send_workout(uuid, text, text, text, jsonb), coach_delete_workout(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- Endurecimento de segurança
-- ---------------------------------------------------------------------------
-- avatar_url só aceita URL do bucket 'avatars' deste projeto (troque o domínio
-- se for recriar o projeto)
alter table profiles drop constraint if exists profiles_avatar_url_check;
alter table profiles add constraint profiles_avatar_url_check
  check (avatar_url is null or (
    avatar_url like 'https://ziwytmprflhnhxynwwxz.supabase.co/storage/v1/object/public/avatars/%'
    and char_length(avatar_url) <= 300
  ));

-- função de trigger não precisa ser chamável pela API
revoke all on function workouts_guard_coach() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Excluir minha conta (LGPD): apaga o usuário; o resto cai em cascata.
-- As fotos do bucket são apagadas pelo app antes de chamar esta função.
-- ---------------------------------------------------------------------------
create or replace function delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;

-- cor do card de perfil: até 2 cores hex (sólido ou degradê)
alter table public.profiles add column if not exists card_colors text[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_card_colors_check;
alter table public.profiles add constraint profiles_card_colors_check
  check (cardinality(card_colors) <= 2 and array_to_string(card_colors, '') ~ '^(#[0-9a-fA-F]{6}){0,2}$');
grant insert (card_colors) on public.profiles to authenticated;
grant update (card_colors) on public.profiles to authenticated;

-- envio de fichas entre amigos (seguem-se mutuamente): pendente → aceita/recusada
create table if not exists public.workout_sends (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  recipient_id uuid not null references public.profiles(user_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text check (category is null or char_length(category) <= 40),
  description text check (description is null or char_length(description) <= 300),
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array' and jsonb_array_length(exercises) <= 60 and pg_column_size(exercises) < 100000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists workout_sends_recipient_idx on public.workout_sends (recipient_id, status, created_at desc);
create index if not exists workout_sends_sender_idx on public.workout_sends (sender_id);
alter table public.workout_sends enable row level security;
create policy "sends_select_involved" on public.workout_sends for select to authenticated using (auth.uid() in (sender_id, recipient_id));
create policy "sends_insert_friends" on public.workout_sends for insert to authenticated
  with check (
    sender_id = auth.uid() and status = 'pending'
    and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = recipient_id)
    and exists (select 1 from public.follows f where f.follower_id = recipient_id and f.followee_id = auth.uid())
    and (select count(*) from public.workout_sends s where s.sender_id = auth.uid() and s.recipient_id = workout_sends.recipient_id and s.status = 'pending') < 20
  );
create policy "sends_respond_recipient" on public.workout_sends for update to authenticated
  using (recipient_id = auth.uid() and status = 'pending')
  with check (recipient_id = auth.uid() and status in ('accepted', 'declined'));
create policy "sends_delete_sender_pending" on public.workout_sends for delete to authenticated using (sender_id = auth.uid() and status = 'pending');
create policy "sends_delete_recipient_done" on public.workout_sends for delete to authenticated using (recipient_id = auth.uid() and status <> 'pending');
revoke all on public.workout_sends from anon, authenticated;
grant select, delete on public.workout_sends to authenticated;
grant insert (recipient_id, name, category, description, exercises) on public.workout_sends to authenticated;
grant update (status, responded_at) on public.workout_sends to authenticated;
