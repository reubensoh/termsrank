-- Run in the Supabase SQL editor before the code that uses it is merged.
-- The quote a region rests on is shown under it on the document page, as every label has its quote. The public key may
-- read it. Who set the region, and any note for an admin, stay behind the server key.
-- The same column list is in lib/columns.ts.
begin;

revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote)
  on public.documents to anon, authenticated;

-- A check before the change is kept: the quote can be read signed out, and the note and who set it cannot.
set local role anon;
select count(region_quote) from public.documents;
reset role;
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'region_flag', 'select')
     or has_column_privilege('anon', 'public.documents', 'region_by', 'select') then
    raise exception 'a region note is open to the public';
  end if;
end $$;

commit;
