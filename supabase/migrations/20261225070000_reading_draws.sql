-- Run in the Supabase SQL editor. Every AI reading is kept, and none is ever written over (the PO, 25 Dec 2026: keep
-- every reading). A reading the site shows, a second or third reading of the same text, and an admin trial each get a
-- row: the labels after the quote check, the labels the AI gave before it, and any quote the check could not find in
-- the text. Those quotes are never shown anywhere: no page, export or post reads this table. Server key only.
-- A row goes when its document is deleted. No person is recorded.
begin;

create table if not exists public.reading_draws (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  -- first: the reading the site shows. second, third: the same text read again. trial: the admin trial page.
  -- earlier: a reading saved before this table, copied from the points shown.
  role text not null check (role in ('first', 'second', 'third', 'trial', 'earlier')),
  -- Why the document was read: a first reading, a reading again, or a change the weekly check found.
  why text check (why in ('first', 'again', 'change')),
  model text not null,
  prompt_version text not null,
  -- The fingerprint of the text read, so readings of the same text can be told apart from readings of a new one.
  text_hash text,
  points jsonb not null,
  said jsonb not null default '[]'::jsonb,
  dropped jsonb not null default '[]'::jsonb,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0),
  created_at timestamptz not null default now()
);
create index if not exists reading_draws_document on public.reading_draws (document_id, created_at);

alter table public.reading_draws enable row level security;
revoke all on public.reading_draws from anon, authenticated;

-- Text read from the cache is billed apart from the rest: both counts are kept, so the cost of a reading stays exact.
alter table public.reading_log add column if not exists cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0);
alter table public.reading_log add column if not exists cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0);
alter table public.reader_trials add column if not exists cache_write_tokens integer check (cache_write_tokens >= 0);
alter table public.reader_trials add column if not exists cache_read_tokens integer check (cache_read_tokens >= 0);

do $$
begin
  if has_table_privilege('anon', 'public.reading_draws', 'select')
     or has_table_privilege('authenticated', 'public.reading_draws', 'select')
     or has_table_privilege('anon', 'public.reading_draws', 'insert')
     or has_table_privilege('authenticated', 'public.reading_draws', 'insert') then
    raise exception 'reading_draws is open to the public';
  end if;
end $$;

commit;
