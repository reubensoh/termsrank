-- Run in the Supabase SQL editor. The site's daily cap counts every reading that reached the AI in the last day,
-- including those kept in used_readings after their document was deleted with an account, or before a paste was tried
-- again (the security fixes, fix A; the PO, 27 Dec 2026). Nothing else in add_document changes, and its arguments stay
-- the same, so the code live today keeps working.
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
    ) + (
      -- Readings kept after their document went with a deleted account, or before a paste tried again: they reached the
      -- AI, so they count against the site's day too.
      select count(*) from public.used_readings u where u.used_at >= now() - interval '24 hours'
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

commit;
