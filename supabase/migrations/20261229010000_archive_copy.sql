-- An independent copy of each page we read (the PO, 29 Dec 2026): when we read a page we fetched ourselves, the
-- Internet Archive's Wayback Machine is asked to save its own copy, and its address and time are kept with that
-- version. A record no one can say we edited, if a company changes its page and disputes a reading. These columns are
-- private: they are not in the public column grant (20261228030000_rank_every_document.sql).
begin;

alter table public.documents add column if not exists archive_url text;
alter table public.documents add column if not exists archived_at timestamptz;
-- The fingerprint of the text the copy was taken for, so reading the same text again asks for no new copy.
alter table public.documents add column if not exists archived_hash text;
-- 'saved' or 'failed', for the last time we asked. They are deleted with the version, by the deletion job.
alter table public.documents add column if not exists archive_status text check (archive_status in ('saved', 'failed'));

do $$
begin
  if has_column_privilege('anon', 'public.documents', 'archive_url', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'archive_url', 'select') then
    raise exception 'archive_url is open to the public';
  end if;
end $$;

commit;
