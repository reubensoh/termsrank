-- What a trial reading says about the document itself: its industry, whether it is for consumers or businesses, and
-- whether a public body wrote it. Kept so the trial page can compare them with the live reading before any change to the
-- instructions (31 Dec 2026). Admins only, as before. Server key only.
alter table public.reader_trials add column if not exists industry text;
alter table public.reader_trials add column if not exists service_kind text;
alter table public.reader_trials add column if not exists public_body boolean;

do $$
begin
  if has_table_privilege('anon', 'public.reader_trials', 'select')
     or has_table_privilege('authenticated', 'public.reader_trials', 'select') then
    raise exception 'reader_trials is open to the public';
  end if;
end $$;
