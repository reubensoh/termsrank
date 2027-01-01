-- Run in the Supabase SQL editor before the code that uses it is merged.
-- A page that shows an earlier version again (1 Jan 2027): some sites serve two texts under one date. When the change
-- check fetches a text that matches an earlier version we hold, it reads and publishes nothing, and records it here for
-- a person, who keeps the live reading unless the swap has settled. swap_back_times counts the checks in a row that saw
-- it (reset to 0 when the live text is back, keeping the date and version as the record). Private: not in the public
-- grant, so only the server key reads them.
begin;

alter table public.documents add column if not exists swap_back_at timestamptz;
alter table public.documents add column if not exists swap_back_version uuid references public.document_versions (id) on delete set null;
alter table public.documents add column if not exists swap_back_times int not null default 0;

commit;
