-- Run in the Supabase SQL editor before the code that uses it is merged.
-- When a reading again, or a search for a document's facts, started: the admin page shows "Reading now", refuses a
-- second start, and batches skip the document. Server key only: never granted to the public key.
begin;

alter table public.documents add column if not exists reading_started_at timestamptz;

-- A check before the change is kept: the public key cannot read it.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'reading_started_at', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'reading_started_at', 'select') then
    raise exception 'reading_started_at is open to the public';
  end if;
end $$;

commit;
