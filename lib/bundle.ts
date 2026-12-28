import { FINDING_MAX } from "./reading";
import { withinLimit } from "./quote-limit";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { SYSTEM } from "./instructions";
import { applyRecourse, LIMITS, standing, TAGS } from "./recourse";
import { MODEL } from "./versions";

// A bundle reading, for the admin trial only (the PO, 27 Dec 2026): an add-on read in one call with the documents it
// names, answering the eight points for the deal they make together. Nothing here is shown to the public or ranked.
// The live instructions are unchanged: this adds one section after them, for this mode alone.
export const BUNDLE_VERSION = "bundle-2";
export const BUNDLE_AT_ONCE = 6;

export const BUNDLE_RULE = `
BUNDLE READING
You are given more than one document. Document 1 is an add-on: extra terms for one product or feature. The others are documents it names as applying too. Answer the eight questions for a person who uses that product, so for the deal all of these documents make together, not for document 1 alone. Where the rules above say "the document", read all of these documents together. Where a rule above assumes there is one document, this section wins.
- Where the documents say which one wins in a conflict, follow those words, but only for a real conflict: the person cannot follow both on the same matter.
- Where one document is silent on a matter, or covers less of it, and another speaks to it, that is not a conflict. Both bind the person.
- Where a document hands a matter to another, for example "as described in" or "governed by", read the other document for that matter. If that document is not given, the finding says so, and the label rests only on the documents given. Never use what you know of a document that is not given.
- A clause about "these terms" covers only its own document, unless its words say it covers the others too, for example by defining the terms to include them.
- A commitment in the person's favour made only in some regions is CC, as the rules above say. A clause against the person counts wherever it applies: on question 7, a waiver that binds people in some regions is still R. The finding names the region.
- Then label each point as if every clause that binds the person were in one document, using the rules above.
- On question 5, the terms as a whole are all of these documents, and each document's own changes clause is a notice rule for the terms, not one feature's notice rule. Give the lowest label any document's own changes clause earns. A document that says nothing on its own changes does not count, and the finding names it.
- Copy every quote exactly from one document, and set doc to that document's number. When the label rests on a document other than document 1, the finding names that document.`;

const quote = z.object({ text: z.string(), section: z.string(), doc: z.number().int().min(1) });
const Bundle = z.object({
  recourse: z.object({
    reach_beyond_service: z.boolean(),
    reach_binds_others: z.boolean(),
    reach_other: z.enum(["this_service", "no_waiver", "silent"]),
    injury_death: z.enum(["excluded", "kept", "silent"]),
    limits: z.array(z.enum(LIMITS)),
    quotes: z.array(quote.extend({ tag: z.enum(TAGS) })),
  }),
  points: z.array(
    z.object({
      n: z.number().int().min(1).max(8),
      label: z.enum(["C", "CC", "N", "R", "X"]),
      finding: z.string().describe("One or two plain sentences. Starts with 'It says'. No verdict."),
      quotes: z.array(quote).max(2),
    }),
  ),
});

export type BundleDoc = { id: string; title: string; url: string; text: string };

const flat = (s: string) =>
  s.toLowerCase().replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const MAX_TEXT = 400_000;

// A document longer than the live reader takes is never read in a bundle: a cut bundle is not scored.
export const isCut = (docs: { text: string }[]) => docs.some((d) => d.text.length > MAX_TEXT);

// The documents as data, numbered, each in its own frame that its text cannot close. Each whole, as the live reader
// takes it.
export function bundlePrompt(docs: BundleDoc[]) {
  if (isCut(docs)) throw new Error("A document is too long to read in a bundle.");
  return docs
    .map((d, i) => {
      const { origin, pathname } = new URL(d.url);
      const title = d.title.replace(/["<>]/g, "");
      const page = d.text.replace(/<\s*\/?\s*document[^>]*>/gi, " ");
      return `<document n="${i + 1}" title="${title}" address="${origin}${pathname}">\n${page}\n</document>`;
    })
    .join("\n\n");
}

type Answer = z.infer<typeof Bundle>;
type Q = { text: string; section: string; doc: number };

// A quote stands only if it appears in the document it names, at most 80 words. Each point then keeps its label only
// with a quote that stands, as in every reading.
export function checkBundle(out: Answer, docs: BundleDoc[]) {
  const hays = docs.map((d) => flat(d.text));
  const found = (q: { text: string; doc?: number }) =>
    withinLimit(q.text) && flat(q.text).length > 12 && !!q.doc && q.doc <= hays.length && hays[q.doc - 1].includes(flat(q.text));
  const said = out.points.map((p) => ({ n: p.n, label: p.label }));
  const dropped: { n: number; label: string; text: string; section: string; doc: number }[] = [];
  const checked = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const p = out.points.find((x) => x.n === n);
    if (!p) return { n, label: "X" as const, finding: "It says nothing on this point.", quotes: [] as Q[] };
    for (const q of p.quotes) if (!found(q)) dropped.push({ n, label: p.label, text: clip(q.text, 2000), section: q.section, doc: q.doc });
    const quotes = p.quotes.filter(found).slice(0, 2);
    if (p.label !== "X" && quotes.length === 0) return { n, label: "X" as const, finding: "We could not confirm a quote for this point.", quotes: [] as Q[] };
    return { n, label: p.label, finding: clip(p.finding.trim(), FINDING_MAX), quotes: p.label === "X" ? [] : quotes };
  });
  const recourse = standing(out.recourse, found);
  const seven = applyRecourse(checked[6] as never, recourse);
  const points = checked.map((p) => (p.n === 7 ? (seven.point as typeof p) : p));
  return { points, said, dropped, raised: seven.raised };
}

const client = new Anthropic();

export async function readBundle(docs: BundleDoc[], model: string = MODEL) {
  const response = await client.messages.parse({
    model,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(Bundle) },
    system: [{ type: "text", text: `${SYSTEM}\n${BUNDLE_RULE}`, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: bundlePrompt(docs) }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error("The reader returned no answer.");
  return { ...checkBundle(response.parsed_output, docs), usage: response.usage };
}

// The add-on and the documents it reads with, in the order given to the reader: the add-on first.
export type BundleRow = { id: string; url: string; doc_type: string; kind: string | null; kind_by: string | null; title: string | null; company: string };
export function bundleOf<T extends BundleRow>(addOn: T, docs: T[], leans: (a: T, d: T[]) => T[]): T[] {
  return [addOn, ...leans(addOn, docs)];
}

// Each quote keeps the id of the document it came from, so the result names it even if the documents change later.
export function withSources<P extends { quotes: { doc: number }[] }>(points: P[], ids: string[]) {
  return points.map((p) => ({ ...p, quotes: p.quotes.map((q) => ({ ...q, from: ids[q.doc - 1] ?? null })) }));
}
