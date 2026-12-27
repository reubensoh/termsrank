-- Limits that deleting an account cannot reset (the PO, 27 Dec 2026; the security audit, findings 1 and 3).
-- Run in the Supabase SQL editor before the code that uses it. The code still running today keeps working: it calls
-- the six-argument add_document and the four-argument start_paste, which stay until a later migration drops them.
--
-- 1. Each link a member adds keeps a keyed scramble of their email (member_key), made on the server with a secret the
--    database never sees. Deleting an account clears created_by but keeps member_key, so a new account with the same
--    email (plus tags and Gmail dots removed) starts with the readings already used. Server only: no grant to the public.
-- 2. The site's daily cap counts only links that used a reading (not dead links), and counts them after the account
--    that added them is gone.
begin;

alter table public.documents add column if not exists member_key text;
create index if not exists documents_member_key on public.documents (member_key, created_at) where member_key is not null;

create or replace function public.add_document(p_slug text, p_url text, p_company text, p_viewer uuid, p_limit int, p_site_limit int, p_key text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  made uuid;
begin
  if p_limit is not null and p_key is null then
    raise exception 'no member key';
  end if;
  -- One lock per person, by their key, so two accounts with one email cannot pass the limit at once.
  perform pg_advisory_xact_lock(hashtextextended(coalesce(p_key, p_viewer::text), 0));
  if p_limit is not null then
    perform pg_advisory_xact_lock(hashtextextended('termsrank:site-day', 0));
    if (select count(*) from public.documents
        where (created_by = p_viewer or member_key = p_key) and (status <> 'failed' or ai_used)) >= p_limit then
      return null;
    end if;
    if (select count(*) from public.documents
        where (created_by = p_viewer or member_key = p_key) and created_at >= now() - interval '24 hours') >= 10 then
      raise exception 'too many links today';
    end if;
    if p_site_limit is not null and (
      select count(*) from public.documents d
      where d.created_at >= now() - interval '24 hours'
        and (d.status <> 'failed' or d.ai_used)
        and (d.member_key is not null
          or (d.created_by is not null and not exists (select 1 from public.admins a where a.user_id = d.created_by)))
    ) >= p_site_limit then
      raise exception 'site full today';
    end if;
  end if;
  insert into public.documents (slug, url, company, created_by, member_key)
  values (p_slug, p_url, p_company, p_viewer, case when p_limit is null then null else p_key end)
  returning id into made;
  return made;
end;
$$;
revoke execute on function public.add_document(text, text, text, uuid, int, int, text) from public, anon, authenticated;
grant execute on function public.add_document(text, text, text, uuid, int, int, text) to service_role;

create or replace function public.start_paste(p_document_id uuid, p_viewer uuid, p_limit int, p_tries int, p_key text)
returns text
language plpgsql
set search_path = ''
as $$
begin
  if p_key is null then
    raise exception 'no member key';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  if (select count(*) from public.documents
      where (created_by = p_viewer or member_key = p_key) and (status <> 'failed' or ai_used)) >= p_limit then
    return 'limit';
  end if;
  update public.documents
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1, created_by = p_viewer, member_key = p_key
  where id = p_document_id and (created_by = p_viewer or site_refused) and status = 'failed' and paste_count < p_tries;
  return case when found then 'ok' else 'closed' end;
end;
$$;
revoke execute on function public.start_paste(uuid, uuid, int, int, text) from public, anon, authenticated;
grant execute on function public.start_paste(uuid, uuid, int, int, text) to service_role;

-- When each of a person's used readings was added, as add_document counts them. A function, so the key travels in the
-- request's body and never in an address that request logs keep.
create or replace function public.member_used(p_viewer uuid, p_key text)
returns setof timestamptz
language sql
stable
set search_path = ''
as $$
  select created_at from public.documents
  where (created_by = p_viewer or (p_key is not null and member_key = p_key)) and (status <> 'failed' or ai_used)
  order by created_at;
$$;
revoke execute on function public.member_used(uuid, text) from public, anon, authenticated;
grant execute on function public.member_used(uuid, text) to service_role;

do $$
begin
  if exists (
    select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'documents' and grantee in ('anon', 'authenticated')
      and column_name = 'member_key'
  ) then
    raise exception 'member_key is open to the public';
  end if;
end $$;

commit;
