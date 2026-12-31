import { leagueOf } from "./league";
import { NEXT_VALUE, score, type DocType, type Label } from "./questions";
import { isGovernmentAddress } from "./gov-address";
import { costOf, LIVE_READER } from "./readers";

export const TRIAL_AT_ONCE = 6; // documents a click, three at once, as for "Update 6"

type Quote = { text: string; section?: string };
type Point = { n: number; label: Label; finding?: string; quotes?: Quote[] };
export type TrialDoc = {
  id: string;
  company: string;
  title: string;
  doc_type: string;
  service_kind: string | null;
  url?: string;
  industry?: string | null;
  industry_by?: string | null;
  model?: string | null;
  prompt_version?: string | null;
  points: Point[];
};
export type Trial = {
  document_id: string;
  model?: string | null;
  points: Point[] | null;
  industry?: string | null;
  service_kind?: string | null;
  public_body?: boolean | null;
  error: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_write_tokens?: number | null;
  cache_read_tokens?: number | null;
  created_at: string;
};

const flat = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

// Whether two readings rest a point on the same words: one quote overlaps another, either way round.
export function sameQuote(a: Quote[] = [], b: Quote[] = []): boolean {
  if (!a.length && !b.length) return true;
  return a.some((x) => b.some((y) => flat(x.text).includes(flat(y.text)) || flat(y.text).includes(flat(x.text))));
}

// The trials one reader made: a trial saved before readers could be chosen was read by the live reader.
export const byReader = (trials: Trial[], model: string) => trials.filter((t) => (t.model || LIVE_READER) === model);

// The industry a trial reading would file, by the same rule a live reading uses (lib/run-reading.ts): a public body's
// own document is Government from a government address and Held from any other. Null when the trial kept no answer.
export function triedIndustry(t: Pick<Trial, "industry" | "public_body">, url = ""): string | null {
  if (t.public_body) return isGovernmentAddress(url) ? "Government" : "Held";
  return t.industry ?? null;
}

// What the trial says of the document itself, beside the live reading. A person's choice of industry is never moved
// by a reading, so a different answer there is shown but not counted as a move.
export function factsOf(d: TrialDoc, t: Trial) {
  const will = triedIndustry(t, d.url);
  const person = d.industry_by === "person";
  return {
    industry: { was: d.industry ?? null, will, person, moved: will !== null && !person && will !== (d.industry ?? null) },
    kind: { was: d.service_kind, will: t.service_kind ?? null, moved: t.service_kind != null && t.service_kind !== d.service_kind },
  };
}

// Each tried document's labels now and with the candidate, its score under each set of marks, and its place among the
// tried documents of its own league, now and with the candidate. Each point says too whether its quote moved, and
// fair says the live reading was made with the instructions tried, so any change is the reader's own.
export function compare(docs: TrialDoc[], trials: Trial[], tried?: string) {
  const latest = new Map<string, Trial>();
  for (const t of trials) if (!latest.has(t.document_id) || latest.get(t.document_id)!.created_at < t.created_at) latest.set(t.document_id, t);
  const rows = docs
    .filter((d) => latest.get(d.id)?.points)
    .map((d) => {
      const trial = latest.get(d.id)!;
      const next = trial.points!;
      const type = d.doc_type as DocType;
      const now = score(type, d.points).value;
      const after = score(type, next, NEXT_VALUE).value;
      const marks = score(type, d.points, NEXT_VALUE).value; // the new marks alone, labels unchanged
      const points = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
        const old = d.points.find((p) => p.n === n);
        const was = old?.label ?? "X";
        const will = next.find((p) => p.n === n);
        return {
          n,
          was,
          will: will?.label ?? "X",
          finding: will?.finding ?? "",
          wasFinding: old?.finding ?? "",
          quote: will?.quotes?.[0]?.text ?? "",
          wasQuote: old?.quotes?.[0]?.text ?? "",
          moved: was !== (will?.label ?? "X"),
          quoteMoved: !sameQuote(old?.quotes, will?.quotes),
        };
      });
      const cost = trial.input_tokens != null && trial.output_tokens != null ? costOf(trial.model, trial.input_tokens, trial.output_tokens, trial.cache_write_tokens ?? 0, trial.cache_read_tokens ?? 0) : null;
      return {
        ...d,
        league: leagueOf({ service_kind: d.service_kind, doc_type: type } as never),
        now,
        marks,
        after,
        points,
        cost,
        facts: factsOf(d, trial),
        fair: tried === undefined || d.prompt_version === tried,
      };
    });
  const place = (key: "now" | "after", row: (typeof rows)[number]) =>
    1 + rows.filter((r) => r.league === row.league && r[key] > row[key]).length;
  const placed = rows.map((r) => ({ ...r, placeNow: place("now", r), placeAfter: place("after", r) }));
  const failed = docs.filter((d) => latest.get(d.id)?.error).map((d) => ({ company: d.company, title: d.title, error: latest.get(d.id)!.error! }));
  const costs = placed.map((r) => r.cost).filter((c): c is number => c !== null);
  return {
    rows: placed,
    failed,
    labelsMoved: placed.reduce((s, r) => s + r.points.filter((p) => p.moved).length, 0),
    quotesMoved: placed.reduce((s, r) => s + r.points.filter((p) => p.quoteMoved).length, 0),
    labels: placed.length * 8,
    placesMoved: placed.filter((r) => r.placeNow !== r.placeAfter).length,
    // Industry and kind: only trials that kept an answer count (31 Dec 2026).
    industriesMoved: placed.filter((r) => r.facts.industry.moved).length,
    kindsMoved: placed.filter((r) => r.facts.kind.moved).length,
    factsKept: placed.filter((r) => r.facts.industry.will !== null).length,
    // The average cost of a reading at list price, from the readings whose tokens were kept.
    costEach: costs.length ? costs.reduce((s, c) => s + c, 0) / costs.length : null,
    costed: costs.length,
  };
}

type Compared = ReturnType<typeof compare>;

// The comparison as plain text, one page, for an admin to copy to the team.
export function summary(reader: string, version: string, c: Compared): string {
  const lines = [
    `Reader: ${reader}. Instructions: ${version}.`,
    `Documents tried: ${c.rows.length}. Labels that move: ${c.labelsMoved} of ${c.labels}. Quotes that move: ${c.quotesMoved} of ${c.labels}. Places that move: ${c.placesMoved}.`,
    `Industries that move: ${c.industriesMoved} of ${c.factsKept}. Consumer or business that move: ${c.kindsMoved} of ${c.factsKept}.`,
    c.costEach === null ? "Cost: not recorded." : `Cost at list price: US$${c.costEach.toFixed(3)} a reading, from ${c.costed}.`,
  ];
  for (const r of c.rows) {
    const note = r.fair ? "" : ` Live reading made with ${r.prompt_version ?? "older"} instructions.`;
    lines.push("", `${r.company}, ${r.title}: ${r.now.toFixed(1)} now, ${r.after.toFixed(1)} tried.${note}`);
    const { industry, kind } = r.facts;
    if (industry.moved) lines.push(`  Industry: ${industry.was ?? "none"} to ${industry.will}`);
    if (industry.person && industry.will !== null && industry.will !== industry.was) lines.push(`  Industry: set by a person as ${industry.was}; tried says ${industry.will}`);
    if (kind.moved) lines.push(`  Consumer or business: ${kind.was ?? "none"} to ${kind.will}`);
    for (const p of r.points.filter((x) => x.moved || x.quoteMoved)) {
      lines.push(`  ${p.n}. ${p.was} to ${p.will}${p.moved ? "" : " (label same)"}${p.quoteMoved ? ", quote moved" : ""}`);
      if (p.moved) lines.push(`     Now: ${p.wasFinding}`, `     Tried: ${p.finding}`);
      if (p.quoteMoved) lines.push(`     Quote now: "${p.wasQuote}"`, `     Quote tried: "${p.quote}"`);
    }
  }
  for (const f of c.failed) lines.push("", `${f.company}, ${f.title}: ${f.error}`);
  return lines.join("\n");
}
