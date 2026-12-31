-- Moving a document out of Gambling or Adult shows it to more people, so a reading never does it on its own (the PO,
-- 31 Dec 2026). The reading's answer waits as a suggestion, and a person accepts it in /admin. A move a
-- person makes records who, when and why; a reason is required to move a document out of Gambling or Adult.
-- Run this before the code that reads these columns: /admin stops with an error until they exist.
begin;

alter table public.documents add column if not exists industry_suggested text;
alter table public.documents add column if not exists industry_set_by uuid references auth.users (id) on delete set null;
alter table public.documents add column if not exists industry_set_at timestamptz;
alter table public.documents add column if not exists industry_reason text check (char_length(industry_reason) <= 140);

-- As on 28 Dec, plus: a reading that would move a document out of Gambling or Adult keeps the industry it has, and its
-- answer is kept as a suggestion. Checked here again under the row lock.
create or replace function public.save_reading(p_document_id uuid, p_doc jsonb, p_points jsonb, p_body text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  same_text boolean;
begin
  perform 1 from public.documents where id = p_document_id for update;
  if not found then
    raise exception 'No document %', p_document_id;
  end if;

  same_text := exists (select 1 from public.document_texts t where t.document_id = p_document_id and t.body = p_body);

  insert into public.document_versions
    (document_id, read_at, own_date, effective_on, doc_type, clarity, model, prompt_version, recourse, points, body)
  select d.id, d.read_at, d.own_date, d.effective_on, d.doc_type, d.clarity, d.model, d.prompt_version, d.recourse,
         (select jsonb_agg(jsonb_build_object('n', p.n, 'label', p.label, 'finding', p.finding, 'quotes', p.quotes) order by p.n)
            from public.points p where p.document_id = d.id),
         t.body
  from public.documents d
  join public.document_texts t on t.document_id = d.id
  where d.id = p_document_id
    and t.body is distinct from p_body
    and exists (select 1 from public.points p where p.document_id = d.id);

  insert into public.document_texts (document_id, body) values (p_document_id, p_body)
  on conflict (document_id) do update set body = excluded.body;

  update public.documents d set
    status = 'done',
    error = null,
    -- A tester's pasted text always waits for an admin, even when it lands after an earlier one was published.
    awaiting_check = d.awaiting_check or coalesce((p_doc->>'awaiting_check')::boolean, false),
    industry = case
      when d.industry_by = 'person' then d.industry
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('government', 'held') then d.industry
      -- Never out of Gambling or Adult on a reading alone: a person accepts the answer in /admin (31 Dec 2026).
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('gambling', 'adult')
        and coalesce(regexp_replace(lower(p_doc->>'industry'), '\s', '', 'g'), '') not in ('gambling', 'adult', 'held') then d.industry
      else p_doc->>'industry'
    end,
    industry_suggested = case
      when d.industry_by = 'person' then null
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('government', 'held') then null
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('gambling', 'adult')
        and coalesce(regexp_replace(lower(p_doc->>'industry'), '\s', '', 'g'), '') not in ('gambling', 'adult', 'held') then p_doc->>'industry'
      else nullif(p_doc->>'industry_suggested', '')
    end,
    recourse = p_doc->'recourse',
    company = p_doc->>'company',
    title = p_doc->>'title',
    doc_type = p_doc->>'doc_type',
    service_kind = p_doc->>'service_kind',
    own_date = p_doc->>'own_date',
    -- The same text read again never changes a date we hold. A person may have set it.
    effective_on = case when same_text and d.effective_on is not null then d.effective_on else (p_doc->>'effective_on')::date end,
    clarity = (p_doc->>'clarity')::int,
    other_docs = coalesce(p_doc->'other_docs', '[]'::jsonb),
    model = p_doc->>'model',
    prompt_version = p_doc->>'prompt_version',
    word_count = (p_doc->>'word_count')::int,
    read_at = now()
  where d.id = p_document_id;

  delete from public.points where document_id = p_document_id;
  insert into public.points (document_id, n, label, finding, quotes, raised_by_rule)
  select p_document_id, (x->>'n')::int, x->>'label', coalesce(x->>'finding', ''), coalesce(x->'quotes', '[]'::jsonb),
         coalesce((x->>'raised_by_rule')::boolean, false)
  from jsonb_array_elements(p_points) x;
end;
$$;

-- Only the server, with the secret key, may save a reading.
revoke execute on function public.save_reading(uuid, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.save_reading(uuid, jsonb, jsonb, text) to service_role;

commit;
