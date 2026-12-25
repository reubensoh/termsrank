-- Run in the Supabase SQL editor. Settles the documents read before reading twice, all at once, in one transaction
-- (the PO, 25 Dec 2026). For each document, under its row lock:
--   1. it checks the eight labels are still the ones the printed plan started from, and the text is the one read;
--   2. it keeps the live reading in reading_draws as "earlier", and the two held readings as "trial", each with the
--      fingerprint of the text and the time it was made;
--   3. it replaces the eight points with the settled ones.
-- Any failure, on any document, writes nothing at all. It runs once: a second run finds the earlier readings and stops.
-- Server key only. No person is recorded.
begin;

create or replace function public.settle_held(p_docs jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  d jsonb;
  doc_id uuid;
  doc record;
  hash text;
  labels text;
  done integer := 0;
begin
  if exists (select 1 from public.reading_draws where role = 'earlier') then
    raise exception 'The held readings were settled already.';
  end if;

  for d in select value from jsonb_array_elements(p_docs) loop
    doc_id := (d->>'id')::uuid;
    select id, model, prompt_version, read_at, text_hash into doc from public.documents where id = doc_id for update;
    if not found then
      raise exception 'No document %', doc_id;
    end if;

    select string_agg(p.label, ' ' order by p.n) into labels from public.points p where p.document_id = doc_id;
    if labels is distinct from d->>'before' then
      raise exception 'Document % changed after the plan was printed.', doc_id;
    end if;

    -- All three readings read the same stored text with event-10. The live reading's fingerprint must be the stored
    -- text's. The stored text changes only in save_reading, which sets read_at in the same transaction, so a held
    -- reading made after read_at read that same text: the trial page reads only the stored text.
    select encode(sha256(convert_to(t.body, 'UTF8')), 'hex') into hash from public.document_texts t where t.document_id = doc_id;
    if hash is null or doc.text_hash is null or doc.text_hash <> hash then
      raise exception 'Document % has no text, or not the text it was read from.', doc_id;
    end if;
    if doc.prompt_version is distinct from 'event-10' then
      raise exception 'Document % was not read with event-10.', doc_id;
    end if;

    -- The two held readings: this document's, by the live reader with event-10, made after its live reading.
    if (select count(*) from public.reader_trials r
        where r.id in (select (x #>> '{}')::uuid from jsonb_array_elements(d->'trials') x)
          and r.document_id = doc_id and r.error is null and r.points is not null
          and coalesce(r.model, doc.model) = doc.model and r.version = 'event-10'
          and r.created_at > doc.read_at) <> 2 then
      raise exception 'Document % does not have its two held readings.', doc_id;
    end if;

    insert into public.reading_draws (document_id, role, model, prompt_version, text_hash, points, created_at)
    select doc_id, 'earlier', doc.model, doc.prompt_version, hash,
           jsonb_agg(jsonb_build_object('n', p.n, 'label', p.label, 'finding', p.finding, 'quotes', p.quotes, 'raised_by_rule', p.raised_by_rule) order by p.n),
           doc.read_at
    from public.points p where p.document_id = doc_id;

    insert into public.reading_draws
      (document_id, role, model, prompt_version, text_hash, points, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens, created_at)
    select doc_id, 'trial', coalesce(r.model, doc.model), r.version, hash, r.points,
           coalesce(r.input_tokens, 0), coalesce(r.output_tokens, 0), coalesce(r.cache_write_tokens, 0), coalesce(r.cache_read_tokens, 0), r.created_at
    from public.reader_trials r
    where r.id in (select (x #>> '{}')::uuid from jsonb_array_elements(d->'trials') x);

    delete from public.points where document_id = doc_id;
    insert into public.points (document_id, n, label, finding, quotes, raised_by_rule)
    select doc_id, (x->>'n')::int, x->>'label', coalesce(x->>'finding', ''), coalesce(x->'quotes', '[]'::jsonb),
           coalesce((x->>'raised_by_rule')::boolean, false)
    from jsonb_array_elements(d->'points') x;

    if (select count(*) from public.points where document_id = doc_id) <> 8 then
      raise exception 'Document % would not have eight points.', doc_id;
    end if;
    done := done + 1;
  end loop;
  return done;
end;
$$;

-- Whether the settling has run, for the admin page: a yes or no, never a row of the kept readings.
create or replace function public.held_settled()
returns boolean
language sql
stable
set search_path = ''
as $$ select exists (select 1 from public.reading_draws where role = 'earlier') $$;

revoke execute on function public.held_settled() from public, anon, authenticated;
grant execute on function public.held_settled() to service_role;
revoke execute on function public.settle_held(jsonb) from public, anon, authenticated;
grant execute on function public.settle_held(jsonb) to service_role;

do $$
begin
  if has_function_privilege('anon', 'public.settle_held(jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.settle_held(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.held_settled()', 'execute')
     or has_function_privilege('authenticated', 'public.held_settled()', 'execute') then
    raise exception 'settle_held is open to the public';
  end if;
  if has_table_privilege('anon', 'public.reading_draws', 'select')
     or has_table_privilege('authenticated', 'public.reading_draws', 'select') then
    raise exception 'reading_draws is open to the public';
  end if;
end $$;

commit;
