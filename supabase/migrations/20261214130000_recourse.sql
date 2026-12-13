-- Point 7's recourse rule (brief 5). The answers that stood on a checked quote are kept with each reading, and a
-- point the rule set to R is marked, so a person can check it. Run before the code that writes them.
alter table public.documents add column if not exists recourse jsonb;
alter table public.points add column if not exists raised_by_rule boolean not null default false;
