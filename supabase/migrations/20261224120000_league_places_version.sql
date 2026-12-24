-- The instructions behind each day's score (the PO, 24 Dec 2026). When the instructions change, many scores move in
-- one night; the numbers page must not show that as documents getting better or worse. Rows saved before this column
-- have no version, and say nothing either way.
alter table public.league_places add column if not exists version text;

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
  insert into public.league_places (day, seen_by, document_id, league, place, shared, score, version)
  select p_day, coalesce(r.seen_by, 'public'), r.document_id, r.league, r.place, r.shared, r.score, r.version
  from jsonb_to_recordset(p_rows) as r (seen_by text, document_id uuid, league text, place integer, shared boolean, score numeric, version text);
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
