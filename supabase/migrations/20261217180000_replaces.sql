-- A new version of a document points at the one it replaces (the PO, 17 Dec). From its date on it takes the old one's
-- place in the tables by itself. Run before the code that uses it.
begin;

alter table public.documents add column if not exists replaces uuid references public.documents (id) on delete set null;
alter table public.documents drop constraint if exists documents_replaces_other;
alter table public.documents add constraint documents_replaces_other check (replaces <> id);

-- Known pairs, already read.
update public.documents n set replaces = o.id
from public.documents o
where (n.url, o.url) in (
  ('https://www.dropbox.com/terms2026', 'https://www.dropbox.com/terms'),
  ('https://www.dropbox.com/privacy2026', 'https://www.dropbox.com/privacy')
);

-- The earlier save function, kept until the launch code was live. Nothing calls it now.
drop function if exists public.save_reading(uuid, jsonb, jsonb);

commit;
