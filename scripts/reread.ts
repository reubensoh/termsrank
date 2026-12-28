// Reads every finished document once more, from the text we already hold. No page is fetched.
// The ruling (brief 5): one re-read, stored text only, Telegram left out. A person then checks every point 7 the
// recourse rule set, and Telegram's point 7, by eye, the same day.
//
// Usage, from the project folder (readings stay off on the site; this run alone may read):
//   READINGS_ENABLED=true npx tsx --tsconfig scripts/tsconfig.json --env-file=.env.local scripts/reread.ts
// Add --dry to list what it would read and stop.
// Add --clipped to read again only documents with a finding cut at the old 500 characters (the PO, 28 Dec 2026),
// whatever their prompt version.
import { createClient } from "@supabase/supabase-js";
import { leftOut } from "../lib/left-out";
import { runReading } from "../lib/run-reading";
import { score, type DocType, type Label } from "../lib/questions";
import { PROMPT_VERSION } from "../lib/versions";

type Row = { id: string; url: string; company: string; doc_type: DocType; prompt_version: string | null; dispute_hold: boolean; checked_at: string | null; points: { n: number; label: Label; finding: string | null }[] };

// A finding cut by the old cap ends in the ellipsis the cap added.
export const clipped = (d: Pick<Row, "points">) => d.points.some((p) => (p.finding ?? "").endsWith("…"));

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.from("documents").select("id, url, company, doc_type, prompt_version, dispute_hold, checked_at, points(n, label, finding)").eq("status", "done").order("company");
  if (error || !data) throw error ?? new Error("No documents.");
  const rows = (data as Row[]).filter((d) => (process.argv.includes("--clipped") ? clipped(d) : d.prompt_version !== PROMPT_VERSION));
  // A document under dispute is never read again while the dispute is open (legal, 28 Dec 2026).
  for (const d of rows.filter((d) => d.dispute_hold)) console.log("skipped, dispute open:", d.company, d.url);
  const todo = rows.filter((d) => !leftOut(d.url) && !d.dispute_hold);
  for (const d of rows.filter((d) => leftOut(d.url))) console.log("left out:", d.company, d.url);
  console.log(`${todo.length} to read again on ${PROMPT_VERSION}${process.argv.includes("--clipped") ? ", each with a finding cut short" : ""}.`);
  if (process.argv.includes("--dry")) return todo.forEach((d) => console.log("would read:", d.company, d.url));

  for (const d of todo) {
    const { data: text } = await db.from("document_texts").select("body").eq("document_id", d.id).maybeSingle();
    if (!text?.body) {
      console.log("skipped, no stored text:", d.company);
      continue;
    }
    const was = score(d.doc_type, d.points).value;
    const before = new Map(d.points.map((p) => [p.n, p.label]));
    const seven = d.points.find((p) => p.n === 7)?.label ?? "X";
    try {
      await runReading(d.id, d.url, text.body, { again: true });
    } catch (e) {
      console.log("failed, old reading kept:", d.company, (e as Error).message);
      continue;
    }
    const { data: now } = await db.from("documents").select("doc_type, points(n, label, raised_by_rule)").eq("id", d.id).single();
    const pts = (now?.points ?? []) as { n: number; label: Label; raised_by_rule: boolean }[];
    const p7 = pts.find((p) => p.n === 7);
    console.log(`${d.company}: ${was} -> ${score(now!.doc_type as DocType, pts).value}; point 7 ${seven} -> ${p7?.label ?? "X"}${p7?.raised_by_rule ? " (set by the recourse rule: check by eye)" : ""}`);
    // Every mark that moved, so a person can look at any that newly goes against the company (legal, 28 Dec 2026).
    for (const p of pts) if ((before.get(p.n) ?? "X") !== p.label) console.log(`  point ${p.n}: ${before.get(p.n) ?? "X"} -> ${p.label}${p.label === "R" ? " (moved to R: check by eye)" : ""}`);
    // Our own reader's maker gets the provider check on every label (legal, 28 Dec 2026).
    if (/(^|\.)(anthropic\.com|claude\.ai|claude\.com)$/.test(new URL(d.url).hostname)) console.log("  an Anthropic document: run the provider check on every label");
    if (d.checked_at) console.log(`  check cleared (was checked ${d.checked_at.slice(0, 10)}): check again first`);
  }
}

if (process.argv[1]?.endsWith("reread.ts")) main();
