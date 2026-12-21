-- Run in the Supabase SQL editor before the code that uses it is merged.
-- Sub-documents (the PO, 21 Dec 2026): what kind of document each is, found with its quote, and who decided. A
-- sub-document is held through the Held industry, which already keeps it from every public list; held_from keeps the
-- industry it had, for "Show it anyway". Admins only: the public grant on documents names its columns, and these are
-- not among them.
begin;

alter table public.documents add column if not exists kind text
  check (kind in ('main', 'rules', 'extra_agreement', 'add_on', 'website_only'));
alter table public.documents add column if not exists kind_quote text;
alter table public.documents add column if not exists kind_by text check (kind_by in ('reader', 'person'));
alter table public.documents add column if not exists kind_checked_at timestamptz;
alter table public.documents add column if not exists kind_version text;
alter table public.documents add column if not exists held_from text;

do $$
declare c text;
begin
  foreach c in array array['kind', 'kind_quote', 'kind_by', 'kind_checked_at', 'kind_version', 'held_from'] loop
    if has_column_privilege('anon', 'public.documents', c, 'select')
       or has_column_privilege('authenticated', 'public.documents', c, 'select') then
      raise exception 'column % is open to visitors', c;
    end if;
  end loop;
end $$;

commit;
