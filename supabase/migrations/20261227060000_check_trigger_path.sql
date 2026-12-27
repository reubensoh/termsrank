-- The Security Advisor's one warning about our own code: this trigger function had no fixed search path. It names no
-- table, only the row being changed, so an empty path changes nothing it does. Run once in the SQL editor.
alter function public.clear_check_on_reading() set search_path = '';
