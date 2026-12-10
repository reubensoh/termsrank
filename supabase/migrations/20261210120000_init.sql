-- One row per document we have read.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  company text not null default '',
  title text not null default '',
  url text unique not null,
  doc_type text not null default 'terms' check (doc_type in ('terms', 'privacy')),
  service_kind text check (service_kind in ('consumer', 'business')),
  industry text,
  own_date text,
  status text not null default 'queued' check (status in ('queued', 'reading', 'done', 'failed')),
  error text,
  model text,
  prompt_version text,
  word_count int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- The fetched text. Kept private: no policy, so visitors can never read it.
create table public.document_texts (
  document_id uuid primary key references public.documents (id) on delete cascade,
  body text not null
);

-- Eight answers per document. We store labels, never scores.
create table public.points (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  n int not null check (n between 1 and 8),
  label text not null check (label in ('C', 'CC', 'N', 'R', 'X')),
  finding text not null default '',
  quotes jsonb not null default '[]',
  unique (document_id, n)
);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.documents enable row level security;
alter table public.document_texts enable row level security;
alter table public.points enable row level security;
alter table public.admins enable row level security;

create policy "anyone can see documents" on public.documents for select using (true);
create policy "anyone can see points of finished readings" on public.points for select
  using (exists (select 1 from public.documents d where d.id = document_id and d.status = 'done'));
create policy "a person sees their own admin row" on public.admins for select
  using (auth.uid() = user_id);

-- All writes go through the server with the secret key.
revoke insert, update, delete on public.documents, public.points, public.admins from anon, authenticated;
revoke all on public.document_texts from anon, authenticated;

-- Result pages update live when a reading finishes.
alter publication supabase_realtime add table public.documents;
