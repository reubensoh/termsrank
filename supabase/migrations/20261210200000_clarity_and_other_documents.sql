-- Clarity is a separate mark for how plainly a document is written. Not used in the ranking.
alter table public.documents add column clarity int check (clarity between 0 and 100);
-- Other documents the page says also apply, each with the line that says so.
alter table public.documents add column other_docs jsonb not null default '[]';
