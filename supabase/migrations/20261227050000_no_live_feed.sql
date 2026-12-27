-- The documents table leaves the live feed (the security audit, 27 Dec 2026). A feed sends every column of a row that
-- changed to anyone who may read the row, including columns the public may not select. The reading page refreshes
-- itself on a timer instead.
alter publication supabase_realtime drop table public.documents;
