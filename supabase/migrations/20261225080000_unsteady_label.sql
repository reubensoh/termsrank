-- Run in the Supabase SQL editor before the reading twice change is merged (the PO, 25 Dec 2026). Each document is
-- read at least twice. Where all three readings differ on a point, it is saved as U, unsteady: it shows "Our readings
-- did not agree on this point. It is not scored yet." and is left out of the score. Nothing else changes.
begin;

-- The label rule made with the table, whatever its name, is replaced by one that also allows U.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.points'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%label%'
  loop
    execute format('alter table public.points drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.points add constraint points_label_check check (label in ('C', 'CC', 'N', 'R', 'X', 'U'));

commit;
