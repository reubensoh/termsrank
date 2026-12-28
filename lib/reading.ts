import Anthropic from "@anthropic-ai/sdk";
import { withinLimit } from "./quote-limit";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { applyRecourse, LIMITS, standing, TAGS } from "./recourse";
import { isoDate } from "./dates";
import { MODEL } from "./versions";

import { INDUSTRIES } from "./industries";
import { SYSTEM } from "./instructions";
import { SYSTEM_NEXT } from "./reading-next";

export { INDUSTRIES };

const Reading = z.object({
  company: z.string().describe("The company or product name, short, as people say it."),
  title: z.string().describe("The document's own title, without the company name."),
  doc_type: z.enum(["terms", "privacy"]),
  service_kind: z.enum(["consumer", "business"]),
  industry: z.enum(INDUSTRIES).describe("The closest fit from the fixed list."),
  own_date: z.string().nullable().describe("The effective or last updated date the document states, as written. Null if none."),
  effective_on: z
    .string()
    .nullable()
    .describe("The date this version takes effect, as YYYY-MM-DD. Null if it gives only a last updated date, no date, or a date whose day and month are unclear."),
  other_docs: z
    .array(z.object({ name: z.string(), quote: z.string() }))
    .max(8)
    .describe("Other documents this one says also apply, each with the exact line that says so."),
  recourse: z.object({
    reach_beyond_service: z.boolean(),
    reach_binds_others: z.boolean(),
    reach_other: z.enum(["this_service", "no_waiver", "silent"]),
    injury_death: z.enum(["excluded", "kept", "silent"]),
    limits: z.array(z.enum(LIMITS)),
    quotes: z.array(z.object({ text: z.string(), section: z.string(), tag: z.enum(TAGS) })),
  }),
  public_body: z.boolean(),
  points: z.array(
    z.object({
      n: z.number().int().min(1).max(8),
      label: z.enum(["C", "CC", "N", "R", "X"]),
      finding: z.string().describe("One or two plain sentences. Starts with 'It says'. No verdict."),
      quotes: z.array(z.object({ text: z.string(), section: z.string() })).max(2),
    }),
  ),
});

// A quote the check could not find in the text, with the label the AI rested on it.
export type Dropped = { n: number; label: string; text: string; section: string };

// The reader gives no clarity mark: the site's mark is worked out in code from the text.
export type ReadingResult = z.infer<typeof Reading>;

const client = new Anthropic();

const flat = (s: string) =>
  s.toLowerCase().replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const YEARS_AHEAD = 2;

// A date further ahead than any real notice would hide a document from the table for good.
function startDate(value: string | null) {
  const iso = isoDate(value);
  const last = new Date();
  last.setUTCFullYear(last.getUTCFullYear() + YEARS_AHEAD);
  return iso && iso <= last.toISOString().slice(0, 10) ? iso : null;
}

// What the reader writes in its own words is kept short, and a heading stands only if the document has it.
// FINDING_MAX was 500 until 28 Dec 2026: a finding that lists every item on point 7 was cut mid-word (the PO).
export const FINDING_MAX = 1500;
function tidy(out: ReadingResult, hay: string): ReadingResult {
  const heading = <Q extends { section: string }>(q: Q): Q => ({ ...q, section: q.section.length <= 200 && hay.includes(flat(q.section)) ? q.section : "" });
  return {
    ...out,
    company: clip(out.company.trim(), 60),
    title: clip(out.title.trim(), 120),
    own_date: out.own_date && clip(out.own_date.trim(), 120),
    other_docs: out.other_docs.map((d) => ({ ...d, name: clip(d.name.trim(), 120) })),
    recourse: { ...out.recourse, quotes: out.recourse.quotes.map(heading) },
    points: out.points.map((p) => ({ ...p, finding: clip(p.finding.trim(), FINDING_MAX), quotes: p.quotes.map(heading) })),
  };
}

// "next" reads with the candidate instructions, and model names another reader: both for the admin trial page only.
// cacheText caches the document too, for a reading made twice or three times in a row: the later readings read the
// same text from the cache, for about a twentieth of its price.
export async function readDocument(text: string, url: string, version: "current" | "next" = "current", model: string = MODEL, opts: { cacheText?: boolean } = {}) {
  // The page is data: it cannot close its own frame, and an address brings no words of its own after the "?".
  const { origin, pathname } = new URL(url);
  const page = text.slice(0, 400_000).replace(/<\s*\/?\s*document\s*>/gi, " ");
  const prompt = `Source address: ${origin}${pathname}\n\n<document>\n${page}\n</document>`;
  const response = await client.messages.parse({
    model,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(Reading) },
    // The instructions are the same for every reading, so they are cached: read again within minutes, they cost about
    // a twentieth. The model reads exactly the same words either way, and each reading is still its own.
    system: [{ type: "text", text: version === "next" ? SYSTEM_NEXT : SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: opts.cacheText ? [{ type: "text", text: prompt, cache_control: { type: "ephemeral" } }] : prompt }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error("The reader returned no answer.");
  const hay = flat(text);
  const out = tidy(response.parsed_output, hay);

  // A quote stands only if it really appears in the fetched text, at most 80 words (lib/quote-limit.ts).
  const found = (q: { text: string }) => withinLimit(q.text) && flat(q.text).length > 12 && hay.includes(flat(q.text));

  // Kept with the reading, never shown: the labels the AI gave before the quote check, and the quotes it could not
  // confirm, which may be words the AI made up (25 Dec 2026).
  const said = out.points.map((p) => ({ n: p.n, label: p.label }));
  const dropped: Dropped[] = [];
  const checked = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const p = out.points.find((x) => x.n === n);
    if (!p) return { n, label: "X" as const, finding: "It says nothing on this point.", quotes: [] };
    for (const q of p.quotes) if (!found(q)) dropped.push({ n, label: p.label, text: clip(q.text, 2000), section: q.section });
    const quotes = p.quotes.filter(found).slice(0, 2);
    if (p.label !== "X" && quotes.length === 0)
      return { n, label: "X" as const, finding: "We could not confirm a quote for this point.", quotes: [] };
    return { n, label: p.label, finding: p.finding, quotes: p.label === "X" ? [] : quotes };
  });

  // Point 7's recourse rule, applied in code as well as in the prompt.
  const recourse = standing(out.recourse, found);
  const seven = applyRecourse(checked[6], recourse);
  const points = checked.map((p) => (p.n === 7 ? seven.point : p));
  const seen = new Set<string>();
  const other_docs = out.other_docs.filter((d) => {
    const key = d.name.trim().toLowerCase();
    if (!key || seen.has(key) || !found({ text: d.quote })) return false;
    seen.add(key);
    return true;
  });
  return { ...out, effective_on: startDate(out.effective_on), points, other_docs, recourse, raised: seven.raised, said, dropped, usage: response.usage };
}
