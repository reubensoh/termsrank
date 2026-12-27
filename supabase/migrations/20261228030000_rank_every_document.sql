-- Run in the Supabase SQL editor before the code that uses it is merged.
-- Every document is ranked when it says enough (the PO, 28 Dec 2026). A document that is not a main one (an add-on,
-- extra terms, rules, website-only terms) ranks only on the points it answers itself, and medians and the parent
-- table count main documents only, so the public tables need to read each document's kind. The kind is a fact about
-- the document, not about who added it.
begin;

-- The public grant names its columns. Each grant replaces the one before: this is the previous list, plus kind.
revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote,
  parent_quote, parent_kind, checked_at, kind)
  on public.documents to anon, authenticated;

commit;
