-- Clarity is measured in code again, from the text alone (the PO, 19 Dec). The measures behind each score are kept, so
-- the page can show the sums. Run before the code that uses it.
alter table public.documents add column if not exists clarity_measures jsonb;
