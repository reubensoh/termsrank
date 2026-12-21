-- Run in the Supabase SQL editor. What each AI reading cost, so the spend can be watched (the PO, 22 Dec 2026).
-- One row per reading: the document, when, why (a first reading, a reading again, or a change the weekly check found)
-- and the tokens in and out. No person is recorded. Read and written with the server key only.
begin;

create table if not exists public.reading_log (
  id bigint generated always as identity primary key,
  document_id uuid references public.documents (id) on delete set null,
  at timestamptz not null default now(),
  why text not null check (why in ('first', 'again', 'change')),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0)
);
create index if not exists reading_log_at on public.reading_log (at);

alter table public.reading_log enable row level security;
revoke all on public.reading_log from anon, authenticated;

do $$
begin
  if has_table_privilege('anon', 'public.reading_log', 'select')
     or has_table_privilege('authenticated', 'public.reading_log', 'select') then
    raise exception 'reading_log is open to the public';
  end if;
end $$;

commit;
