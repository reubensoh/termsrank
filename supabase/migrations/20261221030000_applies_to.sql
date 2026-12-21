-- Run in the Supabase SQL editor before the code that uses it is merged.
-- Where a document applies, when it says it is for one place only, such as a Singapore version of a company's terms.
-- Empty means the document names no one place. The public key may read it. Who sets it: 20261221040000_region_finder.sql.
-- The same column list is in lib/columns.ts.
begin;

alter table public.documents add column if not exists applies_to text;
alter table public.documents drop constraint if exists documents_applies_to_length;
alter table public.documents add constraint documents_applies_to_length
  check (applies_to is null or char_length(applies_to) between 1 and 40);

revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to)
  on public.documents to anon, authenticated;

-- A check before the change is kept: read the new column the way the site reads, signed out.
-- If this fails, the whole change is undone and nothing is kept.
set local role anon;
select count(applies_to) from public.documents;
reset role;

commit;
