-- The corner box reads a member's own recent links on every page they open (29 Dec 2026). An index on who added a
-- document, newest first, keeps that a quick lookup as the table grows. Safe to run more than once.
create index if not exists documents_created_by_created_at on public.documents (created_by, created_at desc);
