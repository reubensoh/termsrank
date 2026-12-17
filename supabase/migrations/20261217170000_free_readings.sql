-- Three free readings for each person in total (the PO, 17 Dec), in place of three a day.
begin;

-- Adds a link to read. Counts and adds in one step, one at a time for each person, so many requests at once cannot
-- pass the limit. A link we could not read does not use up a free reading, so links are also held to ten a day.
-- No limit given means none (admins). Gives nothing back when the free readings are used.
create or replace function public.add_document(p_slug text, p_url text, p_company text, p_viewer uuid, p_limit int)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  made uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_viewer::text, 0));
  if p_limit is not null then
    if (select count(*) from public.documents where created_by = p_viewer and status <> 'failed') >= p_limit then
      return null;
    end if;
    if (select count(*) from public.documents where created_by = p_viewer and created_at >= now() - interval '24 hours') >= 10 then
      raise exception 'too many links today';
    end if;
  end if;
  insert into public.documents (slug, url, company, created_by) values (p_slug, p_url, p_company, p_viewer) returning id into made;
  return made;
end;
$$;
revoke execute on function public.add_document(text, text, text, uuid, int) from public, anon, authenticated;
grant execute on function public.add_document(text, text, text, uuid, int) to service_role;

-- Claims a tester's own failed link for pasted text, under the same lock and the same limit. Hidden before the
-- reading starts. Answers 'ok', 'limit' or 'closed'.
create or replace function public.start_paste(p_document_id uuid, p_viewer uuid, p_limit int, p_tries int)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_viewer::text, 0));
  if (select count(*) from public.documents where created_by = p_viewer and status <> 'failed') >= p_limit then
    return 'limit';
  end if;
  update public.documents
  set status = 'reading', error = null, awaiting_check = true, paste_count = paste_count + 1
  where id = p_document_id and created_by = p_viewer and status = 'failed' and paste_count < p_tries;
  return case when found then 'ok' else 'closed' end;
end;
$$;
revoke execute on function public.start_paste(uuid, uuid, int, int) from public, anon, authenticated;
grant execute on function public.start_paste(uuid, uuid, int, int) to service_role;

commit;
