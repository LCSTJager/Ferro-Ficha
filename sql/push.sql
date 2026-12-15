-- Notificações push (Web Push). Rodar uma vez no Supabase.
-- Peças: tabela de assinaturas, config privada (segredo + chaves VAPID), gatilhos e lembrete diário.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.push_config (key text primary key, value text not null);
insert into private.push_config (key, value)
  values ('hook_secret', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (key) do nothing;

-- Um aparelho = uma linha.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_nudge_at timestamptz
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subs_select_own on public.push_subscriptions;
create policy push_subs_select_own on public.push_subscriptions for select using (user_id = auth.uid());
-- escrita só pelas funções abaixo

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 300))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

create or replace function public.push_public_key()
returns text language sql security definer set search_path = public as $$
  select value from private.push_config where key = 'vapid_public';
$$;

-- Só a Edge Function (service_role) lê/escreve a config.
create or replace function public.push_get_config()
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from private.push_config;
$$;
create or replace function public.push_set_vapid(p_pub text, p_priv text)
returns void language sql security definer set search_path = public as $$
  insert into private.push_config (key, value) values ('vapid_public', p_pub), ('vapid_private', p_priv)
  on conflict (key) do update set value = excluded.value;
$$;

revoke all on function public.push_subscribe(text,text,text,text), public.push_unsubscribe(text), public.push_public_key(),
  public.push_get_config(), public.push_set_vapid(text,text) from public, anon, authenticated;
grant execute on function public.push_subscribe(text,text,text,text), public.push_unsubscribe(text), public.push_public_key() to authenticated;
grant execute on function public.push_get_config(), public.push_set_vapid(text,text) to service_role;

-- Dispara a Edge Function (assíncrono; não atrasa nem derruba o insert original).
create or replace function private.push_notify(p_user uuid, p_title text, p_body text, p_url text, p_tag text)
returns void language plpgsql security definer set search_path = public, private, extensions as $$
begin
  if not exists (select 1 from public.push_subscriptions where user_id = p_user) then return; end if;
  perform net.http_post(
    url := 'https://ziwytmprflhnhxynwwxz.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-push-secret', (select value from private.push_config where key = 'hook_secret')),
    body := jsonb_build_object('user_id', p_user, 'title', p_title, 'body', p_body, 'url', p_url, 'tag', p_tag)
  );
exception when others then
  null; -- push nunca pode quebrar o fluxo principal
end $$;

-- Ficha recebida / respondida
create or replace function private.tg_push_send() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare nm text;
begin
  if tg_op = 'INSERT' then
    select display_name into nm from public.profiles where user_id = new.sender_id;
    perform private.push_notify(new.recipient_id, coalesce(nm, 'Alguém') || ' te mandou uma ficha', new.name, '/workouts', 'send-' || new.id);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    select display_name into nm from public.profiles where user_id = new.recipient_id;
    perform private.push_notify(new.sender_id,
      coalesce(nm, 'Seu amigo') || case when new.status = 'accepted' then ' aceitou a ficha' else ' recusou a ficha' end,
      new.name, '/workouts', 'resp-' || new.id);
  end if;
  return null;
end $$;
drop trigger if exists push_on_send on public.workout_sends;
create trigger push_on_send after insert or update of status on public.workout_sends
  for each row execute function private.tg_push_send();

-- Comentário no treino (avisa o dono, nunca o próprio autor)
create or replace function private.tg_push_comment() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare owner uuid; nm text;
begin
  select user_id into owner from public.sessions where id = new.session_id;
  if owner is null or owner = new.author_id then return null; end if;
  select display_name into nm from public.profiles where user_id = new.author_id;
  perform private.push_notify(owner, coalesce(nm, 'Alguém') || ' comentou no seu treino', left(new.body, 100), '/history', 'cmt-' || new.session_id);
  return null;
end $$;
drop trigger if exists push_on_comment on public.session_comments;
create trigger push_on_comment after insert on public.session_comments
  for each row execute function private.tg_push_comment();

-- "Faz tempo que você não treina": 1x/dia, 5+ dias parado, no máximo 1 lembrete a cada 7 dias
create or replace function private.push_nudges() returns void
language plpgsql security definer set search_path = public, private as $$
declare r record; n int; titles text[] := array[
  'Os ferros estão com saudade',
  'O supino perguntou de você',
  'Bora voltar pra ficha?',
  'Sua ficha está pegando poeira'];
begin
  for r in
    select u.user_id, u.last_at from (
      select s.user_id, (select max(x.start_time) from public.sessions x where x.user_id = s.user_id) as last_at
      from public.push_subscriptions s
      group by s.user_id
      having bool_and(s.last_nudge_at is null or s.last_nudge_at < now() - interval '7 days')
    ) u
    where u.last_at is not null and u.last_at < now() - interval '5 days'
  loop
    n := greatest(5, floor(extract(epoch from (now() - r.last_at)) / 86400)::int);
    perform private.push_notify(r.user_id, titles[1 + floor(random() * array_length(titles, 1))::int],
      'Faz ' || n || ' dias sem treino. Um treino curto já vale.', '/dashboard', 'nudge');
    update public.push_subscriptions set last_nudge_at = now() where user_id = r.user_id;
  end loop;
end $$;

select cron.unschedule('push-nudges') where exists (select 1 from cron.job where jobname = 'push-nudges');
select cron.schedule('push-nudges', '0 20 * * *', $$select private.push_nudges()$$); -- 17h em Brasília

-- Botão "Testar" no Perfil: manda um aviso de teste para o próprio usuário.
create or replace function public.push_test() returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  perform private.push_notify(auth.uid(), 'Aviso de teste', 'Se você leu isso, está tudo certo.', '/perfil', 'test');
end $$;
revoke all on function public.push_test() from public, anon;
grant execute on function public.push_test() to authenticated;
