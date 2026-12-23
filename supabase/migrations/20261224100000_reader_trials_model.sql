-- Which AI read each admin trial, and the tokens it used, so the trial page can compare readers on what they read and
-- what they cost (the PO, 24 Dec 2026). A trial saved before this was read by the live reader. Server key only.
alter table public.reader_trials add column if not exists model text;
alter table public.reader_trials add column if not exists input_tokens integer check (input_tokens >= 0);
alter table public.reader_trials add column if not exists output_tokens integer check (output_tokens >= 0);
create index if not exists reader_trials_model on public.reader_trials (version, model, created_at desc);

do $$
begin
  if has_table_privilege('anon', 'public.reader_trials', 'select')
     or has_table_privilege('authenticated', 'public.reader_trials', 'select') then
    raise exception 'reader_trials is open to the public';
  end if;
end $$;
