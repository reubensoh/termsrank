-- Each ranked document's place in its league, one row per document per day (Singapore time), kept by the nightly
-- job (lib/places.ts). Places are as someone signed out sees them. Read and written with the server key only.
create table if not exists public.league_places (
  day date not null,
  document_id uuid not null references public.documents (id) on delete cascade,
  league text not null check (league in ('consumer-terms', 'consumer-privacy', 'business-terms', 'business-privacy')),
  place integer not null check (place > 0),
  shared boolean not null default false,
  score numeric(4, 1) not null check (score between 0 and 100),
  primary key (day, document_id)
);

create index if not exists league_places_document on public.league_places (document_id, day);

alter table public.league_places enable row level security;
revoke all on public.league_places from anon, authenticated;

-- A day's places, replaced in one statement: a second run on the same day leaves one set, never two.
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
  insert into public.league_places (day, document_id, league, place, shared, score)
  select p_day, r.document_id, r.league, r.place, r.shared, r.score
  from jsonb_to_recordset(p_rows) as r (document_id uuid, league text, place integer, shared boolean, score numeric);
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
