-- The wait list for readings (the PO, 26 Dec 2026). When the AI provider's spending limit is reached, a new reading
-- waits here instead of failing, with any pasted text kept, and new readings join the list without calling the AI.
-- An admin's "Read the waiting ones", or the nightly job, reads them in order once the limit has reset.
-- Server only: nobody signed in or out can read or write it.
begin;

create table if not exists public.reading_queue (
  document_id uuid primary key references public.documents (id) on delete cascade,
  body text,
  opts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists reading_queue_order on public.reading_queue (created_at);

alter table public.reading_queue enable row level security;
revoke all on public.reading_queue from anon, authenticated;

do $$
begin
  if has_table_privilege('anon', 'public.reading_queue', 'select')
     or has_table_privilege('authenticated', 'public.reading_queue', 'select')
     or has_table_privilege('anon', 'public.reading_queue', 'insert')
     or has_table_privilege('authenticated', 'public.reading_queue', 'insert') then
    raise exception 'reading_queue is open to the public';
  end if;
end $$;

commit;
