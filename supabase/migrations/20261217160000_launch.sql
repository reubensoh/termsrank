-- The launch list (17 Dec). Run before the code that uses it. All or nothing.
begin;

-- When a document takes effect, as the document says. A later date keeps it out of the tables until that day.
alter table public.documents add column if not exists effective_on date;
-- The parent company, set by a person in /admin.
alter table public.documents add column if not exists parent text;
-- A tester pasted this text. Only they and admins see the reading until an admin publishes it.
alter table public.documents add column if not exists awaiting_check boolean not null default false;
alter table public.documents add column if not exists paste_count int not null default 0;
-- The site itself refused our reader, so a tester may not paste its text.
alter table public.documents add column if not exists site_refused boolean not null default false;

update public.documents set site_refused = true
where status = 'failed' and error in (
  'This site asks robots not to read that page.',
  'This site reserves its text from machine reading.',
  'The site refused our reader.'
);
-- Known facts for documents already read.
update public.documents set effective_on = '2027-01-01'
where url like 'https://www.perplexity.ai/hub/legal/terms-of-service%' and own_date = 'January 1, 2027';
update public.documents set parent = 'Microsoft' where company = 'GitHub';

-- Earlier versions. When a page's text changes, the old reading and its text are kept here. Private: no policy.
create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  saved_at timestamptz not null default now(),
  read_at timestamptz,
  own_date text,
  effective_on date,
  doc_type text,
  clarity int,
  model text,
  prompt_version text,
  recourse jsonb,
  points jsonb not null,
  body text not null
);
create index if not exists document_versions_document on public.document_versions (document_id, saved_at desc);
alter table public.document_versions enable row level security;
revoke all on public.document_versions from anon, authenticated;
grant select, insert on public.document_versions to service_role;

-- The public guard, with pasted readings that wait for an admin.
drop policy if exists "anyone can see documents outside the guard" on public.documents;
create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or (
      coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
      and (not awaiting_check or created_by = auth.uid())
    )
  );

-- Saves a whole reading in one transaction: the text, the document and its eight points change together or not at
-- all. If the text changed, the old version is kept first. An industry only a person sets (Government, Held) is
-- kept, read under the row lock. The earlier three-part function stays until this code is live, then goes.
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
      when coalesce(regexp_replace(lower(d.industry), '\s', '', 'g'), '') in ('government', 'held') then d.industry
      else p_doc->>'industry'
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

-- Adds a link to read. Counts and adds in one step, one at a time for each person, so many requests at once cannot
-- pass the daily limit. No limit given means none (admins). Gives nothing back when the limit is reached.
create or replace function public.add_document(p_slug text, p_url text, p_company text, p_viewer uuid, p_limit int)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  made uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_viewer::text, 0));
  if p_limit is not null and (
    select count(*) from public.documents where created_by = p_viewer and created_at >= now() - interval '24 hours'
  ) >= p_limit then
    return null;
  end if;
  insert into public.documents (slug, url, company, created_by) values (p_slug, p_url, p_company, p_viewer) returning id into made;
  return made;
end;
$$;
revoke execute on function public.add_document(text, text, text, uuid, int) from public, anon, authenticated;
grant execute on function public.add_document(text, text, text, uuid, int) to service_role;

commit;
