-- Run in the Supabase SQL editor after 20261222230000_over_18_anon.sql.
-- The PO, 23 Dec 2026: a person may ask for one email when a reading they added goes live after a check or a hold.
-- Off for everyone at first. Readings that finish while the person waits send no email.
begin;

-- Who asked, and when. The stop token lets an email's own link turn it off without signing in. Deleted with the account.
create table if not exists public.reading_emails (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stop_token uuid not null unique default gen_random_uuid(),
  asked_at timestamptz not null default now()
);
alter table public.reading_emails enable row level security;
drop policy if exists "a person sees whether they asked" on public.reading_emails;
create policy "a person sees whether they asked" on public.reading_emails for select using (user_id = auth.uid());
-- A person may read only that they asked. The token stays behind the server key.
revoke all on public.reading_emails from anon, authenticated;
grant select (user_id, asked_at) on public.reading_emails to authenticated;

-- When the one email went, so a reading held again and shown again does not send a second one.
alter table public.documents add column if not exists live_emailed_at timestamptz;

commit;
