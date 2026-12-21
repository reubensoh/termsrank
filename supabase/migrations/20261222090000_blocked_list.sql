-- Run in the Supabase SQL editor. Sites that block our reader, in public (the PO, 22 Dec 2026).
-- 1. A server that turned our reader away (401, 403, 429, 451) may be listed, and a robots file's count of the readers
--    it lets in is kept. The list is read with the server key only: no grant to the public.
-- 2. Anyone signed in may paste a page whose site blocks our reader. The pasted reading becomes theirs and counts
--    against their free readings, as their own paste would.
begin;

do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.documents'::regclass and con.contype = 'c' and att.attname = 'refusal_reason'
  loop
    execute format('alter table public.documents drop constraint %I', c);
  end loop;
end $$;

alter table public.documents add constraint documents_refusal_reason_check
  check (refusal_reason in ('robots_all', 'robots_ours', 'tdm', 'server_401', 'server_403', 'server_429', 'server_451'));
alter table public.documents add column if not exists refusal_others int;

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
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1, created_by = p_viewer
  where id = p_document_id and (created_by = p_viewer or site_refused) and status = 'failed' and paste_count < p_tries;
  return case when found then 'ok' else 'closed' end;
end;
$$;

do $$
begin
  if exists (
    select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'documents' and grantee in ('anon', 'authenticated')
      and column_name in ('refusal_reason', 'refusal_rule', 'refusal_checked_at', 'refusal_others') and privilege_type = 'SELECT'
  ) then
    raise exception 'a refusal column is open to the public';
  end if;
end $$;

commit;
