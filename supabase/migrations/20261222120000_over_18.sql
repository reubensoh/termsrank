-- Run in the Supabase SQL editor before the code that uses it is merged, and after 20261222100000_reading_log.sql.
-- The PO, 22 Dec 2026: Gambling and Adult show only to people who tick "I am 18 or over" in their account. Off for
-- everyone at first. Admins still see every reading. The same names are in lib/industries.ts.
begin;

-- Who ticked it, and when. No date of birth. Deleted with the account.
create table if not exists public.over_18 (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ticked_at timestamptz not null default now()
);
alter table public.over_18 enable row level security;
-- A person can see only their own tick, which the documents rule below reads. The server sets and clears it.
drop policy if exists "a person sees their own tick" on public.over_18;
create policy "a person sees their own tick" on public.over_18 for select using (user_id = auth.uid());
revoke all on public.over_18 from anon, authenticated;
grant select on public.over_18 to authenticated;

-- Gambling and Adult: signed in and ticked, where before signed in was enough. The rest of the rule is unchanged.
drop policy if exists "anyone can see documents outside the guard" on public.documents;
create policy "anyone can see documents outside the guard" on public.documents for select
  using (
    exists (select 1 from public.admins a where a.user_id = auth.uid())
    or (
      coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('held')
      and (not awaiting_check or created_by = auth.uid())
      and (
        coalesce(regexp_replace(lower(industry), '\s', '', 'g'), '') not in ('gambling', 'adult')
        or exists (select 1 from public.over_18 o where o.user_id = auth.uid())
      )
      and (status = 'done' or created_by = auth.uid())
    )
  );

-- The admin list of free readings also says how many each person has used, counted as add_document counts them.
drop function if exists public.list_allowances();
create function public.list_allowances()
returns table (email text, free_readings int, set_at timestamptz, used int)
language sql
security definer
set search_path = ''
as $$
  select u.email::text, a.free_readings, a.set_at,
    (select count(*) from public.documents d where d.created_by = a.user_id and (d.status <> 'failed' or d.ai_used))::int
  from public.allowances a join auth.users u on u.id = a.user_id order by u.email;
$$;
revoke execute on function public.list_allowances() from public, anon, authenticated;
grant execute on function public.list_allowances() to service_role;

commit;
