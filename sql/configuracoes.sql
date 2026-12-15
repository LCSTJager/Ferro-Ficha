-- Configurações: perfil privado + pedidos de seguir, aceite dos termos.
-- Compatível com o app anterior (colunas novas têm default, funções só ganham colunas).

-- ---------- Perfil privado ----------
alter table public.profiles add column if not exists is_private boolean not null default false;
grant insert (is_private) on public.profiles to authenticated;
grant update (is_private) on public.profiles to authenticated;

alter table public.follows add column if not exists status text not null default 'accepted';
alter table public.follows drop constraint if exists follows_status_check;
alter table public.follows add constraint follows_status_check check (status in ('pending', 'accepted'));
grant update (status) on public.follows to authenticated;

-- o servidor decide o status (o cliente não escolhe): perfil privado => pendente
create or replace function private.tg_follow_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select case when p.is_private then 'pending' else 'accepted' end into new.status
  from public.profiles p where p.user_id = new.followee_id;
  return new;
end $$;
drop trigger if exists follow_status on public.follows;
create trigger follow_status before insert on public.follows for each row execute function private.tg_follow_status();

-- quem é seguido aceita (ou recusa/remove apagando)
drop policy if exists follows_accept_followee on public.follows;
create policy follows_accept_followee on public.follows for update to authenticated
  using (followee_id = auth.uid()) with check (followee_id = auth.uid() and status = 'accepted');
drop policy if exists follows_delete_followee on public.follows;
create policy follows_delete_followee on public.follows for delete to authenticated using (followee_id = auth.uid());

-- perfil privado só aparece (completo) para quem foi aceito
drop policy if exists profiles_select_authenticated on public.profiles;
drop policy if exists profiles_select_visible on public.profiles;
create policy profiles_select_visible on public.profiles for select to authenticated using (
  not is_private or user_id = auth.uid() or exists (
    select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = profiles.user_id and f.status = 'accepted')
);

-- ao virar público, os pedidos pendentes são aceitos
create or replace function private.tg_profile_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_private and not new.is_private then
    update public.follows set status = 'accepted' where followee_id = new.user_id and status = 'pending';
  end if;
  return null;
end $$;
drop trigger if exists profile_public on public.profiles;
create trigger profile_public after update of is_private on public.profiles for each row execute function private.tg_profile_public();

-- dados básicos (nome, @, foto, cor) de qualquer pessoa, mesmo de perfil privado
create or replace function public.profiles_basic(p_ids uuid[])
returns table (user_id uuid, username text, display_name text, avatar_url text, card_colors text[], is_private boolean)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, p.display_name, p.avatar_url, p.card_colors, p.is_private
  from public.profiles p where auth.uid() is not null and p.user_id = any(p_ids) limit 200
$$;
revoke all on function public.profiles_basic(uuid[]) from public, anon;
grant execute on function public.profiles_basic(uuid[]) to authenticated;

drop function if exists public.search_profiles(text);
create or replace function public.search_profiles(p_query text)
returns table (user_id uuid, username text, display_name text, avatar_url text, card_colors text[], is_private boolean)
language sql stable security definer set search_path = public as $$
  select p.user_id, p.username, p.display_name, p.avatar_url, p.card_colors, p.is_private
  from public.profiles p
  where auth.uid() is not null and length(trim(p_query)) >= 2 and p.user_id <> auth.uid()
    and (strpos(lower(p.username), lower(trim(p_query))) > 0 or strpos(lower(p.display_name), lower(trim(p_query))) > 0)
  order by p.username limit 20
$$;
revoke all on function public.search_profiles(text) from public, anon;
grant execute on function public.search_profiles(text) to authenticated;

drop function if exists public.profile_social(uuid);
create or replace function public.profile_social(p_user uuid)
returns table (followers bigint, following bigint, i_follow boolean, i_pending boolean)
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.follows where followee_id = p_user and status = 'accepted'),
         (select count(*) from public.follows where follower_id = p_user and status = 'accepted'),
         exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = p_user and status = 'accepted'),
         exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = p_user and status = 'pending')
$$;
revoke all on function public.profile_social(uuid) from public, anon;
grant execute on function public.profile_social(uuid) to authenticated;

-- lista de seguidores/seguindo: só quem pode ver o perfil enxerga a lista; dados de perfis privados ficam ocultos
drop function if exists public.follow_list(uuid, text);
create or replace function public.follow_list(p_user uuid, p_kind text)
returns table (user_id uuid, username text, display_name text, avatar_url text, prs jsonb, last_session_at timestamptz, i_follow boolean, is_me boolean, card_colors text[], i_pending boolean)
language sql stable security definer set search_path = public as $$
  with allowed as (
    select exists (
      select 1 from public.profiles t where t.user_id = p_user and (
        not t.is_private or t.user_id = auth.uid() or exists (
          select 1 from public.follows x where x.follower_id = auth.uid() and x.followee_id = t.user_id and x.status = 'accepted'))
    ) as ok
  )
  select p.user_id, p.username, p.display_name, p.avatar_url,
         case when see.ok then p.prs else '[]'::jsonb end,
         case when see.ok then p.last_session_at else null end,
         exists (select 1 from public.follows x where x.follower_id = auth.uid() and x.followee_id = p.user_id and x.status = 'accepted'),
         p.user_id = auth.uid(), p.card_colors,
         exists (select 1 from public.follows x where x.follower_id = auth.uid() and x.followee_id = p.user_id and x.status = 'pending')
  from public.follows f
  join public.profiles p on p.user_id = case when p_kind = 'followers' then f.follower_id else f.followee_id end
  cross join allowed
  cross join lateral (select (not p.is_private or p.user_id = auth.uid() or exists (
      select 1 from public.follows y where y.follower_id = auth.uid() and y.followee_id = p.user_id and y.status = 'accepted')) as ok) see
  where case when p_kind = 'followers' then f.followee_id else f.follower_id end = p_user
    and f.status = 'accepted' and p_kind in ('followers', 'following')
    and auth.uid() is not null and allowed.ok
  order by f.created_at desc limit 200
$$;
revoke all on function public.follow_list(uuid, text) from public, anon;
grant execute on function public.follow_list(uuid, text) to authenticated;

-- enviar ficha exige amizade aceita nos dois sentidos
drop policy if exists sends_insert_friends on public.workout_sends;
create policy sends_insert_friends on public.workout_sends for insert to authenticated with check (
  sender_id = auth.uid() and status = 'pending'
  and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = workout_sends.recipient_id and f.status = 'accepted')
  and exists (select 1 from public.follows f where f.follower_id = workout_sends.recipient_id and f.followee_id = auth.uid() and f.status = 'accepted')
  and (select count(*) from public.workout_sends s where s.sender_id = auth.uid() and s.recipient_id = workout_sends.recipient_id and s.status = 'pending') < 20
);

-- avisos: pedido de seguir / pedido aceito
create or replace function private.tg_push_follow() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare nm text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    select display_name into nm from public.profiles where user_id = new.follower_id;
    perform private.push_notify(new.followee_id, coalesce(nm, 'Alguém') || ' quer te seguir', 'Aceite ou recuse em Configurações.', '/configuracoes', 'freq-' || new.follower_id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    select display_name into nm from public.profiles where user_id = new.followee_id;
    perform private.push_notify(new.follower_id, coalesce(nm, 'Alguém') || ' aceitou seu pedido', 'Agora vocês se seguem.', '/perfil', 'facc-' || new.followee_id);
  end if;
  return null;
end $$;
drop trigger if exists push_on_follow on public.follows;
create trigger push_on_follow after insert or update of status on public.follows for each row execute function private.tg_push_follow();

-- ---------- Aceite dos termos ----------
create table if not exists public.user_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  terms_version text not null,
  accepted_at timestamptz not null default now()
);
alter table public.user_consents enable row level security;
drop policy if exists consents_select_own on public.user_consents;
create policy consents_select_own on public.user_consents for select to authenticated using (user_id = auth.uid());
revoke all on public.user_consents from anon, authenticated;
grant select on public.user_consents to authenticated;

create or replace function public.accept_terms(p_version text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.user_consents (user_id, terms_version, accepted_at) values (auth.uid(), left(p_version, 40), now())
  on conflict (user_id) do update set terms_version = excluded.terms_version, accepted_at = now();
end $$;
revoke all on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;
