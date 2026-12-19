-- Ready for people to sign up themselves (the PO, 19 Dec 2026). Run before the code that uses it.
begin;

-- Free readings for one person, when an admin gives them more or fewer than everyone's three. Only the server reads it.
create table if not exists public.allowances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  free_readings int not null check (free_readings between 0 and 1000),
  set_at timestamptz not null default now()
);
alter table public.allowances enable row level security;

-- A reading the AI answered counts as used, even when it then failed (the security audit, finding 4).
alter table public.documents add column if not exists ai_used boolean not null default false;

-- An admin sets one person's free readings by their email. False when no account has that email.
create or replace function public.set_allowance(p_email text, p_readings int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid;
begin
  select id into who from auth.users where lower(email) = lower(trim(p_email));
  if who is null then
    return false;
  end if;
  insert into public.allowances (user_id, free_readings) values (who, p_readings)
  on conflict (user_id) do update set free_readings = excluded.free_readings, set_at = now();
  return true;
end;
$$;
revoke execute on function public.set_allowance(text, int) from public, anon, authenticated;
grant execute on function public.set_allowance(text, int) to service_role;

create or replace function public.list_allowances()
returns table (email text, free_readings int, set_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  select u.email::text, a.free_readings, a.set_at from public.allowances a join auth.users u on u.id = a.user_id order by u.email;
$$;
revoke execute on function public.list_allowances() from public, anon, authenticated;
grant execute on function public.list_allowances() to service_role;

-- Adds a link to read, as before, with a limit for the whole site each day. Everyone's links but admins' count
-- towards it. Counts and adds in one step, so many requests at once cannot pass either limit.
create or replace function public.add_document(p_slug text, p_url text, p_company text, p_viewer uuid, p_limit int, p_site_limit int)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  made uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_viewer::text, 0));
  if p_limit is not null then
    perform pg_advisory_xact_lock(hashtextextended('termsrank:site-day', 0));
    if (select count(*) from public.documents where created_by = p_viewer and (status <> 'failed' or ai_used)) >= p_limit then
      return null;
    end if;
    if (select count(*) from public.documents where created_by = p_viewer and created_at >= now() - interval '24 hours') >= 10 then
      raise exception 'too many links today';
    end if;
    if p_site_limit is not null and (
      select count(*) from public.documents d
      where d.created_at >= now() - interval '24 hours' and d.created_by is not null
        and not exists (select 1 from public.admins a where a.user_id = d.created_by)
    ) >= p_site_limit then
      raise exception 'site full today';
    end if;
  end if;
  insert into public.documents (slug, url, company, created_by) values (p_slug, p_url, p_company, p_viewer) returning id into made;
  return made;
end;
$$;
revoke execute on function public.add_document(text, text, text, uuid, int, int) from public, anon, authenticated;
grant execute on function public.add_document(text, text, text, uuid, int, int) to service_role;

-- Pasting into one's own failed link: an answered reading now counts too.
create or replace function public.start_paste(p_document_id uuid, p_viewer uuid, p_limit int, p_tries int)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_viewer::text, 0));
  if (select count(*) from public.documents where created_by = p_viewer and (status <> 'failed' or ai_used)) >= p_limit then
    return 'limit';
  end if;
  update public.documents
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1
  where id = p_document_id and created_by = p_viewer and status = 'failed' and paste_count < p_tries;
  return case when found then 'ok' else 'closed' end;
end;
$$;

commit;
