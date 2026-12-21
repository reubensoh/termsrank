-- Run in the Supabase SQL editor before the code that uses it is merged.
-- The repeat check (the PO, 21 Dec 2026): a fingerprint of each document's text, and, for a link to a document we hold
-- already, the document it repeats. Admins only: the public grant on documents names its columns
-- (20261221080000_parent_kind.sql), and these are not among them.
begin;

alter table public.documents add column if not exists text_hash text;
alter table public.documents add column if not exists same_as uuid references public.documents(id) on delete cascade;
create index if not exists documents_text_hash on public.documents (text_hash);

-- Texts saved before this change: the same fingerprint the code makes (sha256 of the UTF-8 text, in hex).
update public.documents d
set text_hash = encode(sha256(convert_to(t.body, 'UTF8')), 'hex')
from public.document_texts t
where t.document_id = d.id and d.text_hash is null and t.body is not null;

-- A check before the change is kept: neither can be read signed out or by a signed-in visitor.
do $$
begin
  if has_column_privilege('anon', 'public.documents', 'text_hash', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'text_hash', 'select')
     or has_column_privilege('anon', 'public.documents', 'same_as', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'same_as', 'select') then
    raise exception 'a repeat column is open to visitors';
  end if;
end $$;

commit;

-- How many we hold, and how many share their text with another: those are repeats already read.
select count(*) filter (where text_hash is not null) as fingerprinted,
       count(*) filter (where text_hash in (select text_hash from public.documents where text_hash is not null group by text_hash having count(*) > 1)) as sharing_text
from public.documents;
