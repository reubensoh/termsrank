-- Run in the Supabase SQL editor. Regions need no person (the PO, 21 Dec 2026): a region the document's own quote does
-- not prove is left empty, with no note to check. This clears the notes made before, and leaves every region a person
-- set, and every region a quote proved, as it is. Nothing public changes: an empty region shows nothing.
begin;

update public.documents
set region_flag = null, region_suggested = null, region_quote = case when applies_to is null then null else region_quote end
where region_flag is not null and region_by is distinct from 'person';

commit;

select count(*) filter (where region_flag is not null) as region_notes_left from public.documents;
