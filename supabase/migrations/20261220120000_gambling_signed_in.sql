-- Gambling readings show to signed-in people only (the PO, 20 Dec 2026). A signed-out visitor gets no row, and so no
-- points either. Held stays from everyone but admins; a reading waiting for an admin shows only to whoever added it.
-- The same names are in lib/industries.ts.
begin;

drop policy if exists "anyone can see documents outside the guard" on public.documents;
create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or (
      coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
      and (not awaiting_check or created_by = auth.uid())
      and (coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('gambling') or auth.uid() is not null)
    )
  );

commit;
