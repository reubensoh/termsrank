-- Run in the Supabase SQL editor. Documents we did not read: the rule a site publishes against automated reading, as
-- last checked. Admins only for now: no grant to the public.
begin;

alter table public.documents add column if not exists refusal_reason text check (refusal_reason in ('robots_all', 'robots_ours', 'tdm'));
alter table public.documents add column if not exists refusal_rule text;
alter table public.documents add column if not exists refusal_checked_at timestamptz;

do $$
begin
  if exists (
    select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'documents' and grantee in ('anon', 'authenticated')
      and column_name in ('refusal_reason', 'refusal_rule', 'refusal_checked_at') and privilege_type = 'SELECT'
  ) then
    raise exception 'a refusal column is open to the public';
  end if;
end $$;

commit;
