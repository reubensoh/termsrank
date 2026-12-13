-- The public guard (brief 5). Documents in Gambling, Government or Held never reach the public, not even through
-- the public key in the browser. Admins still see them. The same three names are in lib/industries.ts.
drop policy "anyone can see documents" on public.documents;

create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('gambling', 'government', 'held')
    or exists (select 1 from public.admins a where a.user_id = auth.uid())
  );

-- Points already follow their document: the points policy reads public.documents, where the rule above applies.
