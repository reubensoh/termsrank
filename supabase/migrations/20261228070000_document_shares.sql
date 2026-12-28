-- How often each document page is shared from its own share buttons, one number per document per day (Singapore
-- time), beside its views (the PO, 28 Dec 2026). As with views, no IP address, cookie, account or network is stored:
-- only the document, the day and the count. Read and written with the server key only.
alter table public.document_views add column if not exists shares integer not null default 0 check (shares >= 0);

-- One share, added in one statement, so two at once never lose a count.
create or replace function public.count_share(p_document_id uuid)
returns void
language sql
security invoker
set search_path = public
as $$
  insert into public.document_views (document_id, day, shares)
  values (p_document_id, (now() at time zone 'Asia/Singapore')::date, 1)
  on conflict (document_id, day) do update set shares = public.document_views.shares + 1;
$$;

revoke all on function public.count_share(uuid) from public, anon, authenticated;
grant execute on function public.count_share(uuid) to service_role;

-- Self-check: the public can neither read the counts nor add to them, views or shares.
do $$
begin
  if has_table_privilege('anon', 'public.document_views', 'select')
     or has_table_privilege('authenticated', 'public.document_views', 'select')
     or has_function_privilege('anon', 'public.count_view(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.count_view(uuid)', 'execute')
     or has_function_privilege('anon', 'public.count_share(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.count_share(uuid)', 'execute') then
    raise exception 'document_views is open to the public';
  end if;
end $$;
