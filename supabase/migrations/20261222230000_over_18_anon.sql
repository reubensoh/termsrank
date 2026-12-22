-- Run in the Supabase SQL editor after 20261222120000_over_18.sql.
-- The documents rule reads public.over_18. Signed-out visitors had no select on it, so every document query they
-- made failed, and the site showed no readings. Their rule finds no row (auth.uid() is null), so they still see
-- no Gambling or Adult readings and no one's tick. This matches how public.admins is granted.
grant select on public.over_18 to anon;
