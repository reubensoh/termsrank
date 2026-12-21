-- Run in the Supabase SQL editor before the code that uses it is merged.
-- A person's check of one reading (the PO, 21 Dec 2026). A check means a person compared every finding, and each
-- point not found, with the document. Only the day it was checked is public; who checked and which reading stay with
-- the server. A check clears itself whenever what was checked changes: a new reading, or any change to its findings.
begin;

alter table public.documents add column if not exists checked_at timestamptz;
alter table public.documents add column if not exists checked_by uuid;
alter table public.documents add column if not exists checked_by_name text;
alter table public.documents add column if not exists checked_read_at timestamptz;
alter table public.documents add column if not exists checked_prompt text;

-- The public grant names its columns. Each grant replaces the one before: this is the previous list, plus checked_at.
revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote,
  parent_quote, parent_kind, checked_at)
  on public.documents to anon, authenticated;

-- A new reading clears the check.
create or replace function public.clear_check_on_reading() returns trigger language plpgsql as $$
begin
  if new.read_at is distinct from old.read_at or new.prompt_version is distinct from old.prompt_version then
    new.checked_at := null;
    new.checked_by := null;
    new.checked_by_name := null;
    new.checked_read_at := null;
    new.checked_prompt := null;
  end if;
  return new;
end $$;
drop trigger if exists clear_check_on_reading on public.documents;
create trigger clear_check_on_reading before update on public.documents
  for each row execute function public.clear_check_on_reading();

-- Any change to a reading's findings clears its check.
create or replace function public.clear_check_on_points() returns trigger language plpgsql security definer set search_path = public as $$
declare d uuid;
begin
  if tg_op = 'DELETE' then d := old.document_id; else d := new.document_id; end if;
  update public.documents
  set checked_at = null, checked_by = null, checked_by_name = null, checked_read_at = null, checked_prompt = null
  where id = d and checked_at is not null;
  return null;
end $$;
revoke all on function public.clear_check_on_points() from public, anon, authenticated;
drop trigger if exists clear_check_on_points on public.points;
create trigger clear_check_on_points after insert or update or delete on public.points
  for each row execute function public.clear_check_on_points();

-- A check before the change is kept: the day can be read signed out, and who checked cannot.
do $$
declare c text;
begin
  if not has_column_privilege('anon', 'public.documents', 'checked_at', 'select') then
    raise exception 'checked_at is not readable signed out';
  end if;
  foreach c in array array['checked_by', 'checked_by_name', 'checked_read_at', 'checked_prompt'] loop
    if has_column_privilege('anon', 'public.documents', c, 'select')
       or has_column_privilege('authenticated', 'public.documents', c, 'select') then
      raise exception 'column % is open to visitors', c;
    end if;
  end loop;
end $$;

commit;
