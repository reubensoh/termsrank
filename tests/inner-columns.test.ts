import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOC_COLUMNS, HELD_COLUMNS, PUBLIC_DOCUMENT_COLUMNS, PUBLIC_POINT_COLUMNS } from "@/lib/columns";
import { CARD_COLUMNS } from "@/lib/share";
import { LEAGUE_COLUMNS } from "@/lib/league";

const sql = readFileSync("supabase/migrations/20261220150000_inner_columns.sql", "utf8");
// Each grant replaces the one before, so the newest migration that grants a table's columns is the rule.
const migrations = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
const granted = (table: string) => {
  const pattern = new RegExp(`grant select \\(([^)]*)\\)\\s+on public\\.${table} to anon, authenticated;`);
  const m = migrations.map((f) => readFileSync(`supabase/migrations/${f}`, "utf8").match(pattern)).filter(Boolean).at(-1);
  return m ? m[1].split(/,\s*/).map((c) => c.trim()) : [];
};
// The columns a select string names, the table's own and those inside points(...).
const columnsOf = (select: string) => {
  const inner = select.match(/points\(([^)]*)\)/)?.[1] ?? "";
  const own = select.replace(/,?\s*points\([^)]*\)/, "");
  const split = (s: string) => s.split(",").map((c) => c.trim()).filter(Boolean);
  return { own: split(own), points: split(inner) };
};
const INNER = ["created_by", "member_key", "error", "paste_count", "ai_used", "recourse", "created_at", "site_refused", "same_as", "text_hash", "kind_quote", "kind_by", "kind_checked_at", "kind_version", "held_from"];

describe("the columns the public key may read", () => {
  it("let the public read a document's region, revoking the rest first (21 Dec 2026)", () => {
    const region = readFileSync("supabase/migrations/20261221030000_applies_to.sql", "utf8");
    expect(region).toContain("revoke all on public.documents from anon, authenticated;");
    expect(PUBLIC_DOCUMENT_COLUMNS).toContain("applies_to");
  });

  it("are granted in the database exactly as the code lists them", () => {
    expect(granted("documents")).toEqual([...PUBLIC_DOCUMENT_COLUMNS]);
    expect(granted("points")).toEqual([...PUBLIC_POINT_COLUMNS]);
    expect(sql).toContain("revoke all on public.documents from anon, authenticated;");
    expect(sql).toContain("revoke all on public.points from anon, authenticated;");
  });

  // 28 Dec 2026: every document is ranked when it says enough, so the public tables read each document's kind. Who found
  // it and its quote stay inner.
  it("let the public read a document's kind, and nothing else about how it was found", () => {
    expect(PUBLIC_DOCUMENT_COLUMNS).toContain("kind");
    const sql = readFileSync("supabase/migrations/20261228030000_rank_every_document.sql", "utf8");
    expect(sql).toContain("revoke all on public.documents from anon, authenticated;");
    expect(sql).toMatch(/parent_quote, parent_kind, checked_at, kind\)\s+on public\.documents to anon, authenticated;/);
  });

  it("leave out who added a link, its error, its tries and the inner answers", () => {
    for (const c of INNER) expect(PUBLIC_DOCUMENT_COLUMNS).not.toContain(c);
    expect(PUBLIC_POINT_COLUMNS).not.toContain("raised_by_rule");
  });

  it("cover every column a public page asks for", () => {
    for (const select of [DOC_COLUMNS, CARD_COLUMNS, LEAGUE_COLUMNS]) {
      const { own, points } = columnsOf(select);
      for (const c of own) expect(PUBLIC_DOCUMENT_COLUMNS, `${c} in ${select}`).toContain(c);
      for (const c of points) expect(PUBLIC_POINT_COLUMNS, `points.${c}`).toContain(c);
    }
  });

  it("are not enough to read a held or failed link: the server key reads those", () => {
    const { own } = columnsOf(HELD_COLUMNS);
    expect(own.filter((c) => !(PUBLIC_DOCUMENT_COLUMNS as readonly string[]).includes(c))).toEqual(["error", "created_by", "paste_count", "site_refused", "same_as", "held_from", "ai_used"]);
  });
});

describe("the database rule for unfinished links", () => {
  it("shows a link that is not done only to the person who added it, and to admins", () => {
    expect(sql).toContain("and (status = 'done' or created_by = auth.uid())");
    expect(sql).toMatch(/exists \(select 1 from public\.admins a where a\.user_id = auth\.uid\(\)\)\s+or \(/);
  });

  it("checks itself the way the site reads, and is undone whole if that check fails", () => {
    expect(sql).toMatch(/begin;[\s\S]*set local role anon;[\s\S]*set local role authenticated;[\s\S]*reset role;\s+commit;/);
    expect(sql.trim().startsWith("--")).toBe(true);
  });
});

describe("the document page's columns", () => {
  it("are every public column, and the page's points", () => {
    expect(DOC_COLUMNS).toBe(`${PUBLIC_DOCUMENT_COLUMNS.join(", ")}, points(n, label, finding, quotes)`);
  });
});
