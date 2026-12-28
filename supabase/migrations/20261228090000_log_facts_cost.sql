-- The facts call (where a document applies, who provides it, what kind it is) costs money too. Its tokens go in
-- reading_log beside the readings', with why = 'facts', so the monthly close can set the tables beside the bill
-- (the PO, 28 Dec 2026). Nothing else changes. Run this before the code that writes 'facts' rows: until it runs, those
-- rows are refused and the error is only logged, so nothing breaks.
begin;

do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.reading_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%why%'
  loop
    execute format('alter table public.reading_log drop constraint %I', c);
  end loop;
end $$;

alter table public.reading_log
  add constraint reading_log_why_check check (why in ('first', 'again', 'change', 'facts'));

commit;
