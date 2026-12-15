-- Pushes 2: preferências por tipo, seguidor novo, amigo treinou, PR de amigo, lembrete do dia.
-- Fuso fixo: America/Sao_Paulo.

create table if not exists public.push_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sends boolean not null default true,
  comments boolean not null default true,
  follows boolean not null default true,
  friends_train boolean not null default false,
  friends_pr boolean not null default true,
  nudge boolean not null default true,
  nudge_days int not null default 5 check (nudge_days between 2 and 30),
  nudge_hour int not null default 17 check (nudge_hour between 0 and 23),
  daily boolean not null default false,
  daily_hour int not null default 18 check (daily_hour between 0 and 23),
  last_daily_on date
);
alter table public.push_prefs enable row level security;
revoke all on public.push_prefs from anon, authenticated;

create table if not exists public.push_log (
  user_id uuid not null, kind text not null, ref uuid, at timestamptz not null default now()
);
create index if not exists idx_push_log on public.push_log (user_id, kind, ref, at desc);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

create or replace function private.pref_on(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((to_jsonb(p) ->> p_kind)::boolean, p_kind not in ('friends_train', 'daily'))
  from (select 1) d left join public.push_prefs p on p.user_id = p_user;
$$;

-- push_notify agora respeita a preferência (p_kind)
create or replace function private.push_notify(p_user uuid, p_title text, p_body text, p_url text, p_tag text, p_kind text default null)
returns void language plpgsql security definer set search_path = public, private, extensions as $$
begin
  if p_kind is not null and not private.pref_on(p_user, p_kind) then return; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = p_user) then return; end if;
  perform net.http_post(
    url := 'https://ziwytmprflhnhxynwwxz.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-push-secret', (select value from private.push_config where key = 'hook_secret')),
    body := jsonb_build_object('user_id', p_user, 'title', p_title, 'body', p_body, 'url', p_url, 'tag', p_tag)
  );
exception when others then
  null;
end $$;
drop function if exists private.push_notify(uuid, text, text, text, text);

create or replace function public.push_prefs_get() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.push_prefs;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into r from public.push_prefs where user_id = auth.uid();
  if not found then r := row(auth.uid(), true, true, true, false, true, true, 5, 17, false, 18, null)::public.push_prefs; end if;
  return to_jsonb(r) - 'user_id' - 'last_daily_on';
end $$;

create or replace function public.push_prefs_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.push_prefs (user_id) values (auth.uid()) on conflict do nothing;
  update public.push_prefs set
    sends = coalesce((p->>'sends')::boolean, sends),
    comments = coalesce((p->>'comments')::boolean, comments),
    follows = coalesce((p->>'follows')::boolean, follows),
    friends_train = coalesce((p->>'friends_train')::boolean, friends_train),
    friends_pr = coalesce((p->>'friends_pr')::boolean, friends_pr),
    nudge = coalesce((p->>'nudge')::boolean, nudge),
    nudge_days = least(30, greatest(2, coalesce((p->>'nudge_days')::int, nudge_days))),
    nudge_hour = least(23, greatest(0, coalesce((p->>'nudge_hour')::int, nudge_hour))),
    daily = coalesce((p->>'daily')::boolean, daily),
    daily_hour = least(23, greatest(0, coalesce((p->>'daily_hour')::int, daily_hour)))
  where user_id = auth.uid();
end $$;
revoke all on function public.push_prefs_get(), public.push_prefs_set(jsonb) from public, anon;
grant execute on function public.push_prefs_get(), public.push_prefs_set(jsonb) to authenticated;

-- Fichas, comentários e seguidores com textos curtos e preferência
create or replace function private.tg_push_send() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare nm text;
begin
  if tg_op = 'INSERT' then
    select display_name into nm from public.profiles where user_id = new.sender_id;
    perform private.push_notify(new.recipient_id, coalesce(nm, 'Alguém') || ' te mandou uma ficha', new.name, '/workouts', 'send-' || new.id, 'sends');
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    select display_name into nm from public.profiles where user_id = new.recipient_id;
    perform private.push_notify(new.sender_id,
      coalesce(nm, 'Seu amigo') || case when new.status = 'accepted' then ' aceitou a ficha' else ' recusou a ficha' end,
      new.name, '/workouts', 'resp-' || new.id, 'sends');
  end if;
  return null;
end $$;

create or replace function private.tg_push_comment() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare owner uuid; nm text;
begin
  select user_id into owner from public.sessions where id = new.session_id;
  if owner is null or owner = new.author_id then return null; end if;
  select display_name into nm from public.profiles where user_id = new.author_id;
  perform private.push_notify(owner, coalesce(nm, 'Alguém') || ' comentou no seu treino', left(new.body, 100), '/history', 'cmt-' || new.session_id, 'comments');
  return null;
end $$;

create or replace function private.tg_push_follow() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare nm text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    select display_name into nm from public.profiles where user_id = new.follower_id;
    perform private.push_notify(new.followee_id, coalesce(nm, 'Alguém') || ' quer te seguir', 'Aceita?', '/configuracoes', 'freq-' || new.follower_id, 'follows');
  elsif tg_op = 'INSERT' and new.status = 'accepted' then
    select display_name into nm from public.profiles where user_id = new.follower_id;
    perform private.push_notify(new.followee_id, coalesce(nm, 'Alguém') || ' te seguiu', 'Passa lá ver.', '/perfil', 'fnew-' || new.follower_id, 'follows');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    select display_name into nm from public.profiles where user_id = new.followee_id;
    perform private.push_notify(new.follower_id, coalesce(nm, 'Alguém') || ' te aceitou', 'Bora treinar junto.', '/perfil', 'facc-' || new.followee_id, 'follows');
  end if;
  return null;
end $$;

-- Treino novo: avisa quem segue (amigo treinou) e, se bateu PR, o PR
create or replace function private.tg_push_session() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare nm text; pr record; f record; n int; kgtxt text;
begin
  if new.end_time < now() - interval '2 hours' then return null; end if; -- importação de backup não vira aviso
  select display_name into nm from public.profiles where user_id = new.user_id;
  if nm is null then return null; end if; -- sem perfil, ninguém segue

  select e.name, e.kg into pr from (
    select max(ex->>'name') as name, lower(ex->>'name') as k, max((st->>'weight')::numeric) as kg
    from jsonb_array_elements(new.exercises) ex, jsonb_array_elements(coalesce(ex->'sets', '[]'::jsonb)) st
    where coalesce(ex->>'name', '') <> '' and (st->>'weight') ~ '^[0-9]+(\.[0-9]+)?$' and (st->>'weight')::numeric > 0
    group by lower(ex->>'name')
  ) e
  join lateral (
    select max((st->>'weight')::numeric) as prev
    from public.sessions s, jsonb_array_elements(s.exercises) ex2, jsonb_array_elements(coalesce(ex2->'sets', '[]'::jsonb)) st
    where s.user_id = new.user_id and s.id <> new.id and lower(ex2->>'name') = e.k
      and (st->>'weight') ~ '^[0-9]+(\.[0-9]+)?$' and (st->>'weight')::numeric > 0
  ) p on true
  where p.prev is not null and e.kg > p.prev
  order by e.kg / p.prev desc limit 1;

  n := jsonb_array_length(new.exercises);
  for f in select follower_id from public.follows where followee_id = new.user_id and status = 'accepted' loop
    if pr.name is not null and private.pref_on(f.follower_id, 'friends_pr') then
      kgtxt := trim_scale(pr.kg)::text;
      perform private.push_notify(f.follower_id, nm || ' bateu PR', pr.name || ' ' || kgtxt || ' kg', '/perfil', 'pr-' || new.id, 'friends_pr');
    elsif private.pref_on(f.follower_id, 'friends_train')
      and not exists (select 1 from public.push_log l where l.user_id = f.follower_id and l.kind = 'ft' and l.ref = new.user_id and l.at > now() - interval '6 hours') then
      insert into public.push_log (user_id, kind, ref) values (f.follower_id, 'ft', new.user_id);
      perform private.push_notify(f.follower_id, nm || ' treinou', new.workout_name || ' · ' || n || (case when n = 1 then ' exercício' else ' exercícios' end), '/perfil', 'ft-' || new.user_id, 'friends_train');
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists push_on_session on public.sessions;
create trigger push_on_session after insert on public.sessions for each row execute function private.tg_push_session();

-- A cada hora (fuso de Brasília): cutucada de quem sumiu + lembrete do dia de treino
create or replace function private.push_hourly() returns void
language plpgsql security definer set search_path = public, private as $$
declare r record; h int; today date; dow int; n int;
  nt text[] := array['Os ferros estão com saudade', 'O supino perguntou de você', 'Bora voltar pra ficha?', 'Sua ficha está pegando poeira'];
  dt text[] := array['Hoje tem treino?', 'Dia de ferro chegou', 'A ficha tá te esperando', 'Bora suar um pouco?'];
  dn text[] := array['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
begin
  h := extract(hour from now() at time zone 'America/Sao_Paulo')::int;
  today := (now() at time zone 'America/Sao_Paulo')::date;
  dow := extract(dow from now() at time zone 'America/Sao_Paulo')::int;

  -- cutucada: parado há N dias, no máximo 1 por semana, na hora escolhida
  for r in
    select u.user_id, u.last_at from (
      select s.user_id, (select max(x.start_time) from public.sessions x where x.user_id = s.user_id) as last_at
      from public.push_subscriptions s group by s.user_id
      having bool_and(s.last_nudge_at is null or s.last_nudge_at < now() - interval '7 days')
    ) u
    left join public.push_prefs pp on pp.user_id = u.user_id
    where u.last_at is not null
      and u.last_at < now() - make_interval(days => coalesce(pp.nudge_days, 5))
      and coalesce(pp.nudge, true) and coalesce(pp.nudge_hour, 17) = h
  loop
    n := floor(extract(epoch from (now() - r.last_at)) / 86400)::int;
    perform private.push_notify(r.user_id, nt[1 + floor(random() * array_length(nt, 1))::int],
      'Faz ' || n || ' dias sem treino. Um treino curto já vale.', '/dashboard', 'nudge');
    update public.push_subscriptions set last_nudge_at = now() where user_id = r.user_id;
  end loop;

  -- lembrete do dia: hoje é um dia em que a pessoa costuma treinar (2+ das últimas 8 semanas) e ainda não treinou
  for r in
    select pp.user_id from public.push_prefs pp
    where pp.daily and pp.daily_hour = h and pp.last_daily_on is distinct from today
      and exists (select 1 from public.push_subscriptions s where s.user_id = pp.user_id and (s.last_nudge_at is null or s.last_nudge_at::date <> now()::date))
      and not exists (select 1 from public.sessions x where x.user_id = pp.user_id and (x.start_time at time zone 'America/Sao_Paulo')::date = today)
      and (select count(distinct date_trunc('week', x.start_time at time zone 'America/Sao_Paulo')) from public.sessions x
           where x.user_id = pp.user_id and x.start_time > now() - interval '56 days'
             and extract(dow from x.start_time at time zone 'America/Sao_Paulo')::int = dow
             and (x.start_time at time zone 'America/Sao_Paulo')::date < today) >= 2
  loop
    perform private.push_notify(r.user_id, dt[1 + floor(random() * array_length(dt, 1))::int],
      'Você costuma treinar às ' || dn[1 + dow] || '.', '/dashboard', 'daily');
    update public.push_prefs set last_daily_on = today where user_id = r.user_id;
  end loop;

  delete from public.push_log where at < now() - interval '30 days';
end $$;

select cron.unschedule('push-nudges') where exists (select 1 from cron.job where jobname = 'push-nudges');
select cron.unschedule('push-hourly') where exists (select 1 from cron.job where jobname = 'push-hourly');
select cron.schedule('push-hourly', '0 * * * *', $$select private.push_hourly()$$);
drop function if exists private.push_nudges();
