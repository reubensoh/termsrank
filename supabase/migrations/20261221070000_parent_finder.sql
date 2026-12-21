-- Run in the Supabase SQL editor before the code that uses it is merged.
-- The parent company is now found by the AI, from a quote in the text, with the region in the same small call. These
-- columns say who set it, the quote it rests on, any note for an admin, and when it was looked for. Every parent set
-- before today was set by a person, and stays theirs. The quote is shown under the parent line, so the public key may
-- read it. Who set it, and any note, stay behind the server key.
-- The same column list is in lib/columns.ts.
begin;

alter table public.documents add column if not exists parent_by text;
alter table public.documents add column if not exists parent_quote text;
alter table public.documents add column if not exists parent_flag text;
alter table public.documents add column if not exists parent_checked_at timestamptz;
alter table public.documents drop constraint if exists documents_parent_by_values;
alter table public.documents add constraint documents_parent_by_values check (parent_by is null or parent_by in ('reader', 'person'));

update public.documents set parent_by = 'person' where parent is not null and parent_by is null;

revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote,
  parent_quote)
  on public.documents to anon, authenticated;

-- A check before the change is kept: the quote can be read signed out, and the note and who set it cannot.
set local role anon;
select count(parent_quote) from public.documents;
reset role;
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'parent_flag', 'select')
     or has_column_privilege('anon', 'public.documents', 'parent_by', 'select') then
    raise exception 'a parent note is open to the public';
  end if;
end $$;

commit;
