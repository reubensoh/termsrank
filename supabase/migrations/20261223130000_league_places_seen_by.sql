-- Two sets of places each day (the PO, 23 Dec 2026): "all", as an admin or a signed-in member who ticked 18 or over
-- sees them, Gambling and Adult included; and "public", as someone signed out sees them. The table is empty when this
-- runs: the first places are saved by the nightly job after it.
alter table public.league_places add column if not exists seen_by text not null default 'public' check (seen_by in ('public', 'all'));
alter table public.league_places drop constraint if exists league_places_pkey;
alter table public.league_places add primary key (day, seen_by, document_id);
drop index if exists public.league_places_document;
create index if not exists league_places_document on public.league_places (document_id, seen_by, day);

-- A day's places, both sets, replaced in one statement. A row that does not say which set it is in is "public".
create or replace function public.record_places(p_day date, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  saved integer;
begin
  delete from public.league_places where day = p_day;
  insert into public.league_places (day, seen_by, document_id, league, place, shared, score)
  select p_day, coalesce(r.seen_by, 'public'), r.document_id, r.league, r.place, r.shared, r.score
  from jsonb_to_recordset(p_rows) as r (seen_by text, document_id uuid, league text, place integer, shared boolean, score numeric);
  get diagnostics saved = row_count;
  return saved;
end;
$$;

revoke all on function public.record_places(date, jsonb) from public, anon, authenticated;
grant execute on function public.record_places(date, jsonb) to service_role;

-- Self-check: the public can neither read the places nor write them.
do $$
begin
  if has_table_privilege('anon', 'public.league_places', 'select')
     or has_table_privilege('authenticated', 'public.league_places', 'select')
     or has_table_privilege('anon', 'public.league_places', 'insert')
     or has_table_privilege('authenticated', 'public.league_places', 'insert')
     or has_function_privilege('anon', 'public.record_places(date, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.record_places(date, jsonb)', 'execute') then
    raise exception 'league_places is open to the public';
  end if;
end $$;
