-- Admin trials of candidate reading instructions: what a candidate reads from the text we hold, kept beside the live
-- reading for comparison. Nothing here is ever shown to the public. Server key only.
create table if not exists public.reader_trials (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version text not null,
  points jsonb,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists reader_trials_document on public.reader_trials (document_id, created_at desc);

alter table public.reader_trials enable row level security;
revoke all on public.reader_trials from anon, authenticated;

do $$
begin
  if has_table_privilege('anon', 'public.reader_trials', 'select')
     or has_table_privilege('authenticated', 'public.reader_trials', 'select') then
    raise exception 'reader_trials is open to the public';
  end if;
end $$;
