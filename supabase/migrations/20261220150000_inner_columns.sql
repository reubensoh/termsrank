-- Run in the Supabase SQL editor before the code that uses it is merged.
-- 1. A link that is not finished, or failed, is seen only by the person who added it and by admins.
-- 2. The public key reads only the columns the site shows. Who added a link, its error, its paste tries,
--    whether the AI was used and the inner answers stay behind the server key.
-- The same column lists are in lib/columns.ts.
begin;

drop policy if exists "anyone can see documents outside the guard" on public.documents;
create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or (
      coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
      and (not awaiting_check or created_by = auth.uid())
      and (coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('gambling') or auth.uid() is not null)
      and (status = 'done' or created_by = auth.uid())
    )
  );

revoke all on public.documents from anon, authenticated;
grant select (id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version,
  word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check)
  on public.documents to anon, authenticated;

revoke all on public.points from anon, authenticated;
grant select (id, document_id, n, label, finding, quotes) on public.points to anon, authenticated;

-- A check before the change is kept: read the way the site reads, signed out and signed in.
-- If any of these fails, the whole change is undone and nothing is kept.
set local role anon;
select count(*) from (
  select d.id, d.slug, d.status, d.awaiting_check, d.industry, p.n, p.label, p.finding, p.quotes
  from public.documents d left join public.points p on p.document_id = d.id
) visible;
reset role;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000000", "role": "authenticated"}';
set local role authenticated;
select count(*) from public.documents where status = 'done';
reset role;

commit;
