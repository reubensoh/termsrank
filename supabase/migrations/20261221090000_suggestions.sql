-- Run in the Supabase SQL editor before the code that uses it is merged.
-- What the AI suggested for a held region or parent, so a person can accept it in one click in /admin. Admins only:
-- the public grant on documents names its columns (20261221080000_parent_kind.sql), and these are not among them.
begin;

alter table public.documents add column if not exists region_suggested text;
alter table public.documents add column if not exists parent_suggested text;

-- Documents held before this change: take the suggestion from their note, so they can be accepted without a new run.
-- Only the notes whose quote supports the name (lib/region.ts): a new parent name, a quote that may name it for another
-- reason, and a region where only the address disagrees.
update public.documents
set parent_suggested = coalesce(
      substring(parent_flag from '^New parent company: (.+)\. Check it before it groups\.$'),
      substring(parent_flag from '^The quote may name (.+) for another reason\. Check it\.$')),
    parent_kind = case when parent_quote ~* '\m(owns|owned|subsidiary|part of|a member of)\M' then 'owns' else 'provides' end
where parent is null and parent_by is distinct from 'person' and parent_quote is not null
  and (parent_flag like 'New parent company: %' or parent_flag like 'The quote may name % for another reason. Check it.');

update public.documents
set region_suggested = substring(region_flag from '^The AI said (.+?)\. The address suggests ')
where applies_to is null and region_by is distinct from 'person' and region_quote is not null
  and region_flag like 'The AI said %. The address suggests %.'
  and length(substring(region_flag from '^The AI said (.+?)\. The address suggests ')) <= 40;

select count(parent_suggested) as parents_to_accept, count(region_suggested) as regions_to_accept from public.documents;

-- A check before the change is kept: neither can be read signed out.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'region_suggested', 'select')
     or has_column_privilege('anon', 'public.documents', 'parent_suggested', 'select') then
    raise exception 'a suggestion is open to the public';
  end if;
end $$;

commit;
