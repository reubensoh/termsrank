-- Run in the Supabase SQL editor before the code that uses it is merged.
-- The company board (the PO, 31 Dec 2026). A document joins a company only through a parent a person set, never one the
-- reader found, so the board reads a parent only when a person set it. board_parent is that parent, worked out by the
-- database, so the public key never needs to read who set it. It shows nothing the board does not show.
-- A company with both Gambling or Adult documents and ordinary ones shows to signed-out visitors only after a person
-- has looked at its ordinary documents. board_checks records that look: which ordinary documents it covered, who and
-- when. It is read by the server key only.
-- The same column list is in lib/columns.ts.
begin;

alter table public.documents add column if not exists board_parent text
  generated always as (case when parent_by = 'person' then nullif(btrim(parent), '') end) stored;

-- The public grant names its columns. Each grant replaces the one before: this is the previous list, plus board_parent.
revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote,
  parent_quote, parent_kind, checked_at, kind, board_parent)
  on public.documents to anon, authenticated;

create table if not exists public.board_checks (
  company text primary key,
  docs text[] not null,
  checked_by uuid not null,
  checked_at timestamptz not null default now()
);
alter table public.board_checks enable row level security;
revoke all on public.board_checks from anon, authenticated;

-- A check before the change is kept: who set a parent stays private, and so does every look.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'parent_by', 'select') then
    raise exception 'who set a parent is open to the public';
  end if;
  if has_table_privilege('anon', 'public.board_checks', 'select') then
    raise exception 'the company looks are open to the public';
  end if;
end $$;

select count(*) filter (where board_parent is not null) as grouped_by_a_person,
       count(*) filter (where parent is not null and board_parent is null) as parent_from_the_reader
from public.documents;

commit;
