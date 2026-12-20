-- How often each document page is viewed, one number per document per day (Singapore time). No IP address, cookie
-- or account is stored: only the document, the day and the count. Read and written with the server key only.
create table if not exists public.document_views (
  document_id uuid not null references public.documents (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  primary key (document_id, day)
);

alter table public.document_views enable row level security;
revoke all on public.document_views from anon, authenticated;

-- One view, added in one statement, so two at once never lose a count.
create or replace function public.count_view(p_document_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.document_views (document_id, day, views)
  values (p_document_id, (now() at time zone 'Asia/Singapore')::date, 1)
  on conflict (document_id, day) do update set views = public.document_views.views + 1;
$$;

revoke all on function public.count_view(uuid) from public, anon, authenticated;
grant execute on function public.count_view(uuid) to service_role;

-- Self-check: the public can neither read the counts nor add to them.
do $$
begin
  if has_table_privilege('anon', 'public.document_views', 'select')
     or has_table_privilege('authenticated', 'public.document_views', 'select')
     or has_function_privilege('anon', 'public.count_view(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.count_view(uuid)', 'execute') then
    raise exception 'document_views is open to the public';
  end if;
end $$;
