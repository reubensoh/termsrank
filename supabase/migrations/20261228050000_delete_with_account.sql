-- Deleting an account deletes the readings only its owner could see (register item 3; the PO, 28 Dec 2026). Run in the
-- Supabase SQL editor before the code that uses it. Every function the live code calls keeps its arguments.
--
-- 1. used_readings keeps a used reading's scrambled email (member_key) and when it was used, after its document is
--    deleted, so a new account with the same email starts with the readings already used. Server only.
-- 2. dispute_hold marks a document no deletion may touch while a dispute is open. Server only, set by the PO.
-- 3. delete_unseen deletes what one owner added that the public cannot see at that moment: held, waiting for a check,
--    or not read. Its text, kept readings, trials, views and queue row go with it. It skips a document another
--    reading points to (same_as), one on a dispute hold, and one whose reading someone else's paste spent. With no
--    key it refuses. Documents added before keys existed take the owner's key first, so those that stay keep counting.
-- 4. delete_orphans does the same for documents left by accounts deleted before this step, given the keys of every
--    account that still exists. The nightly job runs it. An empty list stops it.
-- 5. A paste tried again after the AI was used counts each try (the security audit, L2): the earlier try is kept in
--    used_readings, dated when the document was added, before the document is reset.
begin;

create table if not exists public.used_readings (
  member_key text not null,
  used_at timestamptz not null,
  recorded_at timestamptz not null default now()
);
create index if not exists used_readings_key on public.used_readings (member_key, used_at);
alter table public.used_readings enable row level security;
revoke all on public.used_readings from anon, authenticated;

alter table public.documents add column if not exists dispute_hold boolean not null default false;

-- A document the public cannot see, as the row rule has it: held, waiting for a person, or not read (failed or
-- still reading). A site that refused our reader is the exception: its address is listed in public, so it stays.
create or replace function public.unseen_doc(d public.documents)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not d.dispute_hold
    and (
      coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') = 'held'
      or coalesce(d.awaiting_check, false)
      or (d.status <> 'done' and not coalesce(d.site_refused, false))
    );
$$;
revoke execute on function public.unseen_doc(public.documents) from public, anon, authenticated;
grant execute on function public.unseen_doc(public.documents) to service_role;

create or replace function public.delete_unseen(p_owner uuid, p_key text)
returns int
language plpgsql
set search_path = ''
as $$
declare
  gone int;
begin
  if p_owner is null then
    raise exception 'no owner';
  end if;
  -- No key, no deletion: the used readings could not be kept, so the account stays.
  if p_key is null then
    raise exception 'no member key';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  -- Documents added before keys existed take the owner's key now, so the ones that stay keep counting after the
  -- account goes, and free readings never restart.
  update public.documents set member_key = p_key where created_by = p_owner and member_key is null;
  with doomed as (
    select d.id, d.created_at, d.status, d.ai_used
    from public.documents d
    where d.created_by = p_owner
      and public.unseen_doc(d)
      and d.member_key = p_key
      and not exists (select 1 from public.documents o where o.same_as = d.id)
  ), kept as (
    insert into public.used_readings (member_key, used_at)
    select p_key, created_at from doomed where status <> 'failed' or ai_used
  )
  delete from public.documents d using doomed where d.id = doomed.id;
  get diagnostics gone = row_count;
  return gone;
end;
$$;
revoke execute on function public.delete_unseen(uuid, text) from public, anon, authenticated;
grant execute on function public.delete_unseen(uuid, text) to service_role;

create or replace function public.delete_orphans(p_live_keys text[])
returns int
language plpgsql
set search_path = ''
as $$
declare
  gone int;
begin
  -- A safety stop: an empty list would make every member's unseen documents look orphaned.
  if p_live_keys is null or cardinality(p_live_keys) = 0 then
    raise exception 'no live keys';
  end if;
  with doomed as (
    select d.id, d.member_key, d.created_at, d.status, d.ai_used
    from public.documents d
    where d.created_by is null
      and d.member_key is not null
      and not (d.member_key = any (p_live_keys))
      and public.unseen_doc(d)
      and not exists (select 1 from public.documents o where o.same_as = d.id)
  ), kept as (
    insert into public.used_readings (member_key, used_at)
    select member_key, created_at from doomed where status <> 'failed' or ai_used
  )
  delete from public.documents d using doomed where d.id = doomed.id;
  get diagnostics gone = row_count;
  return gone;
end;
$$;
revoke execute on function public.delete_orphans(text[]) from public, anon, authenticated;
grant execute on function public.delete_orphans(text[]) to service_role;

-- The limits count used_readings too, by key.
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
  perform pg_advisory_xact_lock(hashtextextended(coalesce(p_key, p_viewer::text), 0));
  if p_limit is not null then
    perform pg_advisory_xact_lock(hashtextextended('termsrank:site-day', 0));
    if (select count(*) from public.documents
        where (member_key = p_key or (member_key is null and created_by = p_viewer)) and (status <> 'failed' or ai_used))
       + (select count(*) from public.used_readings u where u.member_key = p_key) >= p_limit then
      return null;
    end if;
    if (select count(*) from public.documents
        where (member_key = p_key or (member_key is null and created_by = p_viewer)) and created_at >= now() - interval '24 hours')
       + (select count(*) from public.used_readings u where u.member_key = p_key and u.used_at >= now() - interval '24 hours') >= 10 then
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

-- A paste tried again after the AI was used keeps the earlier try as a used reading, then starts afresh.
create or replace function public.start_paste(p_document_id uuid, p_viewer uuid, p_limit int, p_tries int, p_key text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  spent record;
begin
  if p_key is null then
    raise exception 'no member key';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  if (select count(*) from public.documents
      where (member_key = p_key or (member_key is null and created_by = p_viewer)) and (status <> 'failed' or ai_used))
     + (select count(*) from public.used_readings u where u.member_key = p_key) >= p_limit then
    return 'limit';
  end if;
  select id, member_key, created_at, ai_used into spent from public.documents
  where id = p_document_id and (created_by = p_viewer or site_refused) and status = 'failed' and paste_count < p_tries
  for update;
  if not found then
    return 'closed';
  end if;
  if spent.ai_used and spent.member_key is not null then
    -- The date the document was added, so the key is kept no longer than the privacy notice says.
    insert into public.used_readings (member_key, used_at) values (spent.member_key, spent.created_at);
  end if;
  update public.documents
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1, member_key = p_key, ai_used = false
  where id = p_document_id;
  return 'ok';
end;
$$;
revoke execute on function public.start_paste(uuid, uuid, int, int, text) from public, anon, authenticated;
grant execute on function public.start_paste(uuid, uuid, int, int, text) to service_role;

create or replace function public.member_used(p_viewer uuid, p_key text)
returns setof timestamptz
language sql
stable
set search_path = ''
as $$
  select created_at from public.documents
  where ((p_key is not null and member_key = p_key) or (member_key is null and created_by = p_viewer))
    and (status <> 'failed' or ai_used)
  union all
  select used_at from public.used_readings where p_key is not null and member_key = p_key
  order by 1;
$$;
revoke execute on function public.member_used(uuid, text) from public, anon, authenticated;
grant execute on function public.member_used(uuid, text) to service_role;

do $$
begin
  if has_table_privilege('anon', 'public.used_readings', 'select') or has_table_privilege('authenticated', 'public.used_readings', 'select') then
    raise exception 'used_readings is open to visitors';
  end if;
  if exists (
    select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'documents' and grantee in ('anon', 'authenticated')
      and column_name = 'dispute_hold'
  ) then
    raise exception 'dispute_hold is open to the public';
  end if;
end $$;

commit;
