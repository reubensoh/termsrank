-- Run in the Supabase SQL editor before the code that uses it is merged.
-- The region is now found by the AI, from a quote in the text, and checked against the web address. These columns say
-- who set it, the quote it rests on, any note for an admin, and when it was looked for. A person's region always stands.
-- None is granted to the public key: they stay behind the server key, for admins and the server only.
begin;

alter table public.documents add column if not exists region_by text;
alter table public.documents add column if not exists region_quote text;
alter table public.documents add column if not exists region_flag text;
alter table public.documents add column if not exists region_checked_at timestamptz;
alter table public.documents drop constraint if exists documents_region_by_values;
alter table public.documents add constraint documents_region_by_values check (region_by is null or region_by in ('reader', 'person'));

-- A check before the change is kept: the public key still cannot read the inner columns.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'region_quote', 'select')
     or has_column_privilege('anon', 'public.documents', 'region_flag', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'region_by', 'select') then
    raise exception 'a region column is open to the public';
  end if;
end $$;

commit;
