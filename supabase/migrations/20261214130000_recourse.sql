-- Point 7's recourse rule (brief 5, counsel a6b68adbe). Run before the code that uses it. All or nothing.
begin;

-- The answers that stood on a checked quote are kept with each reading, and a point the rule set to R is marked, so
-- a person can check it.
alter table public.documents add column if not exists recourse jsonb;
alter table public.points add column if not exists raised_by_rule boolean not null default false;

-- Saves a whole reading in one transaction: the document and its eight points change together or not at all. A
-- failed save leaves the old reading as it was, and visitors never see a document without its points. The industry
-- is written with the points, never after (counsel's Q3 condition 3). An industry only a person sets (Government,
-- Held) is kept, read under the row lock, so a re-read never undoes a person's choice made while it ran.
create or replace function public.save_reading(p_document_id uuid, p_doc jsonb, p_points jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.documents d set
    status = 'done',
    error = null,
    industry = case
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('government', 'held') then d.industry
      else p_doc->>'industry'
    end,
    recourse = p_doc->'recourse',
    company = p_doc->>'company',
    title = p_doc->>'title',
    doc_type = p_doc->>'doc_type',
    service_kind = p_doc->>'service_kind',
    own_date = p_doc->>'own_date',
    clarity = (p_doc->>'clarity')::int,
    other_docs = coalesce(p_doc->'other_docs', '[]'::jsonb),
    model = p_doc->>'model',
    prompt_version = p_doc->>'prompt_version',
    word_count = (p_doc->>'word_count')::int,
    read_at = now()
  where d.id = p_document_id;
  if not found then
    raise exception 'No document %', p_document_id;
  end if;

  delete from public.points where document_id = p_document_id;
  insert into public.points (document_id, n, label, finding, quotes, raised_by_rule)
  select p_document_id, (x->>'n')::int, x->>'label', coalesce(x->>'finding', ''), coalesce(x->'quotes', '[]'::jsonb),
         coalesce((x->>'raised_by_rule')::boolean, false)
  from jsonb_array_elements(p_points) x;
end;
$$;

-- Only the server, with the secret key, may save a reading.
revoke execute on function public.save_reading(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_reading(uuid, jsonb, jsonb) to service_role;

commit;
