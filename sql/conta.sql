-- Conta: trocar @usuário (se estiver livre) e checar disponibilidade.
create or replace function public.username_available(p_name text)
returns boolean language sql security definer set search_path = public stable as $$
  select auth.uid() is not null and lower(trim(p_name)) ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles where username = lower(trim(p_name)) and user_id <> auth.uid());
$$;

create or replace function public.change_username(p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := lower(trim(p_name));
begin
  if auth.uid() is null then return 'auth'; end if;
  if n !~ '^[a-z0-9_]{3,20}$' then return 'invalid'; end if;
  if exists (select 1 from public.profiles where user_id = auth.uid() and username = n) then return 'same'; end if;
  begin
    update public.profiles set username = n, updated_at = now() where user_id = auth.uid();
  exception when unique_violation then return 'taken';
  end;
  if not found then return 'noprofile'; end if;
  return 'ok';
end $$;
revoke all on function public.username_available(text), public.change_username(text) from public, anon;
grant execute on function public.username_available(text), public.change_username(text) to authenticated;
