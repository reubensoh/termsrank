-- Run in the Supabase SQL editor before the code that uses it is merged.
-- No automatic rereads (the PO, 2 Jan 2027): when the change check finds a document's words have changed, it records
-- the day it first saw the new version here and reads nothing. A reading of the document clears it. Private for now:
-- not in the public grant, so only the server key reads it, until the note that shows it is signed.
begin;

alter table public.documents add column if not exists changed_seen_at timestamptz;

commit;
