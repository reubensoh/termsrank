// What the public key may read. The database grants exactly these columns
// (supabase/migrations/20261220150000_inner_columns.sql, then 20261221030000_applies_to.sql, 20261221050000_region_quote.sql, 20261221070000_parent_finder.sql, 20261221080000_parent_kind.sql 20261221130000_checked.sql, 20261228030000_rank_every_document.sql and 20270101010000_company_board.sql), so a page that asks for any other column fails loudly.
// Who added a link, its error, its paste tries, whether the AI was used, and the inner answers stay behind the
// server key, for admins and the server only.
export const PUBLIC_DOCUMENT_COLUMNS = [
  "id",
  "slug",
  "company",
  "title",
  "url",
  "doc_type",
  "service_kind",
  "industry",
  "own_date",
  "status",
  "model",
  "prompt_version",
  "word_count",
  "read_at",
  "other_docs",
  "replaces",
  "clarity_measures",
  "effective_on",
  "parent",
  "awaiting_check",
  "applies_to",
  "region_quote",
  "parent_quote",
  "parent_kind",
  "checked_at",
  "kind",
  "board_parent", // the parent, only when a person set it (the company board, 1 Jan 2027)
] as const;
export const PUBLIC_POINT_COLUMNS = ["id", "document_id", "n", "label", "finding", "quotes"] as const;

// A document page, as the public key reads it. Written out so the database client knows each column's type.
export const DOC_COLUMNS =
  "id, slug, company, title, url, doc_type, service_kind, industry, own_date, status, model, prompt_version, word_count, read_at, other_docs, replaces, clarity_measures, effective_on, parent, awaiting_check, applies_to, region_quote, parent_quote, parent_kind, checked_at, kind, board_parent, points(n, label, finding, quotes)";
// What the server key reads for one page the public key cannot see: a held, unfinished or failed link.
export const HELD_COLUMNS = "id, url, company, status, error, industry, awaiting_check, created_by, paste_count, site_refused, same_as, held_from, ai_used";
