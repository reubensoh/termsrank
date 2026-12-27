-- A paste never moves a document to whoever pasted it (the PO, 27 Dec 2026; the security audit). The document stays with
-- the person who added it. The paste's reading counts against the person who pasted it, by their email's key: a
-- document's member_key is whose reading it spent, and created_by is who added it.
-- Run in the Supabase SQL editor before the code that uses it. Every function keeps its arguments, so the code live
-- today keeps working.
--
-- A person's used readings are now: those whose key is theirs, and those they added before keys existed (no key).
-- A link of theirs that someone else pasted carries that person's key, so it no longer counts against them.
begin;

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
        where (member_key = p_key or (member_key is null and created_by = p_viewer)) and (status <> 'failed' or ai_used)) >= p_limit then
      return null;
    end if;
    if (select count(*) from public.documents
        where (member_key = p_key or (member_key is null and created_by = p_viewer)) and created_at >= now() - interval '24 hours') >= 10 then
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

-- created_by is never changed here. The pasted reading is the paster's, by their key.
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
      where (member_key = p_key or (member_key is null and created_by = p_viewer)) and (status <> 'failed' or ai_used)) >= p_limit then
    return 'limit';
  end if;
  update public.documents
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1, member_key = p_key
  where id = p_document_id and (created_by = p_viewer or site_refused) and status = 'failed' and paste_count < p_tries;
  return case when found then 'ok' else 'closed' end;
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
  order by created_at;
$$;
revoke execute on function public.member_used(uuid, text) from public, anon, authenticated;
grant execute on function public.member_used(uuid, text) to service_role;

commit;
