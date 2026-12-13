-- Gambling and Government documents are public (the PO, 14 Dec). Only Held stays from the public: a document the
-- reader thinks a public body wrote, until a person sorts it. Admins still see it. The same name is in
-- lib/industries.ts. Runs whether or not 20261213120000_public_guard.sql ran before it.
begin;

drop policy if exists "anyone can see documents" on public.documents;
drop policy if exists "anyone can see documents outside the guard" on public.documents;

create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  );

commit;
