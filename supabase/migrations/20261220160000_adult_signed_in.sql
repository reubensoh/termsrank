-- Run in the Supabase SQL editor before the code that uses it is merged, and after 20261220150000_inner_columns.sql.
-- Adult joins Gambling: shown to signed-in people only. The rest of the rule is unchanged.
-- The same names are in lib/industries.ts.
begin;
drop policy if exists "anyone can see documents outside the guard" on public.documents;
create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or (
      coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
      and (not awaiting_check or created_by = auth.uid())
      and (coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('gambling', 'adult') or auth.uid() is not null)
      and (status = 'done' or created_by = auth.uid())
    )
  );
commit;
