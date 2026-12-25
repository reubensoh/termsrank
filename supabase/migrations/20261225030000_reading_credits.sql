-- Readings a person gets beyond their free ones: a pack, a supporter's year, a paste reward, an admin's gift
-- (the PO, 25 Dec 2026: groundwork for payments). Each grant says where it came from and when it ends, if it does.
-- Empty when created, so nobody's number of readings changes. Only the server reads or writes it.
begin;

create table if not exists public.reading_credits (
  id uuid primary key default gen_random_uuid(),
  -- When an account is deleted, the row stays and loses its link to the person: payment records must be kept for the
  -- years the law sets (counsel, 25 Dec 2026). A row with no person gives nobody readings.
  user_id uuid references auth.users (id) on delete set null,
  amount int not null check (amount between 1 and 1000),
  source text not null check (source in ('admin', 'monthly', 'pack', 'supporter', 'paste_reward', 'refund')),
  expires_at timestamptz,
  -- The payment that bought it, so one payment never gives readings twice.
  payment_ref text unique,
  -- A refund ends the credit from this moment: readings already taken from it stay used, the rest go.
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reading_credits_user on public.reading_credits (user_id, created_at);

alter table public.reading_credits enable row level security;
revoke all on public.reading_credits from anon, authenticated;

do $$
begin
  if has_table_privilege('anon', 'public.reading_credits', 'select')
     or has_table_privilege('authenticated', 'public.reading_credits', 'select') then
    raise exception 'reading_credits is open to the public';
  end if;
end $$;

commit;
