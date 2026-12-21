-- Run in the Supabase SQL editor before the code that uses it is merged.
-- How a parent the reader found is named in its quote: "provides" shows "Provided by", "owns" shows "Owned by". A parent
-- a person set has none, and shows "Parent company". The public key may read it; who set it and any note stay inner.
-- The same column list is in lib/columns.ts.
begin;

alter table public.documents add column if not exists parent_kind text;
alter table public.documents drop constraint if exists documents_parent_kind_values;
alter table public.documents add constraint documents_parent_kind_values check (parent_kind is null or parent_kind in ('provides', 'owns'));

revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote,
  parent_quote, parent_kind)
  on public.documents to anon, authenticated;

-- A check before the change is kept: the kind can be read signed out, and the note and who set it cannot.
set local role anon;
select count(parent_kind) from public.documents;
reset role;
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'parent_flag', 'select')
     or has_column_privilege('anon', 'public.documents', 'parent_by', 'select') then
    raise exception 'a parent note is open to the public';
  end if;
end $$;

commit;
