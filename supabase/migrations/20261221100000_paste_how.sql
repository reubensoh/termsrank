-- Run in the Supabase SQL editor before the code that uses it is merged.
-- How an admin got the text they pasted, kept as the record of the method (the PO, 21 Dec 2026). Admins only: the
-- public grant on documents names its columns (20261221080000_parent_kind.sql), and this is not among them.
begin;

alter table public.documents add column if not exists paste_how text
  check (paste_how in ('page', 'reader', 'pdf', 'other'));

-- A check before the change is kept: it cannot be read signed out or by a signed-in visitor.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'paste_how', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'paste_how', 'select') then
    raise exception 'how a text was copied is open to visitors';
  end if;
end $$;

commit;
