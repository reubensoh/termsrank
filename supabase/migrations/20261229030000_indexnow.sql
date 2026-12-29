-- Run in the Supabase SQL editor. IndexNow (the PO, 29 Dec 2026): which of our own public page addresses we last told
-- search engines about, with a mark that changes when the page materially changes, and when. Plus a pause, for when
-- the service asks us to wait. No person, visitor or account is recorded: only our own addresses. Read and written
-- with the server key only.
begin;

create table if not exists public.indexnow_sent (
  url text primary key check (url like 'https://%'),
  mark text not null,
  sent_at timestamptz not null default now()
);

create table if not exists public.indexnow_pause (
  id boolean primary key default true check (id),
  until timestamptz not null
);

alter table public.indexnow_sent enable row level security;
alter table public.indexnow_pause enable row level security;
revoke all on public.indexnow_sent from anon, authenticated;
revoke all on public.indexnow_pause from anon, authenticated;

do $$
begin
  if has_table_privilege('anon', 'public.indexnow_sent', 'select')
     or has_table_privilege('authenticated', 'public.indexnow_sent', 'select')
     or has_table_privilege('anon', 'public.indexnow_pause', 'select')
     or has_table_privilege('authenticated', 'public.indexnow_pause', 'select') then
    raise exception 'indexnow tables are open to the public';
  end if;
end $$;

commit;
