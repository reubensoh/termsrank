import { meanOfMeans, meanScore } from "./rounding";
import { audienceOf, isMain, placeAll, type Audience, type Placed, type Scored } from "./league";
import { isHidden, isSignedInOnly } from "./industries";
import type { DocType } from "./questions";

// The company board (the PO, 31 Dec 2026, on Grace's proposal). A set is what one person agrees to: one product's main
// terms and privacy policy, in one region. A set's score is the average of its documents, and a company's the average of
// its sets, so a company with many products and one with a single product are averaged on the same footing.
// A document joins a company only through a parent a person set (board_parent), never one the reader found. With none,
// it stands under its own company name. Only documents in force, ranked and visible to this viewer count: the documents
// passed in are already cut to those (lib/league.ts leagueFrom), so a hidden one leaves no trace in a name, count or range.

export type BoardDoc = Scored & { slug?: string; applies_to?: string | null; board_parent?: string | null };

export type CompanySet<D extends BoardDoc = BoardDoc> = {
  key: string;
  product: string;
  region: string | null;
  docs: D[];
  score: number;
  // "terms" or "privacy" when the set has only that kind read; null when it has both.
  only: DocType | null;
};

export type CompanyRow<D extends BoardDoc = BoardDoc> = Scored & {
  key: string;
  sets: CompanySet<D>[];
  brands: string[];
  low: number;
  high: number;
  notCounted: number;
};

const tidy = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
export const keyOf = (s: string) => tidy(s).toLowerCase();
export const companyOf = (d: { company: string; board_parent?: string | null }) => tidy(d.board_parent) || tidy(d.company);

// Generic over the document, so the open row keeps each document's own fields (its points, for the home page).
export function companyBoard<D extends BoardDoc>(docs: D[], audience: Audience, held: ReadonlySet<string> = new Set()): Placed<CompanyRow<D>>[] {
  const groups = new Map<string, { name: string; ranked: D[]; notCounted: number }>();
  for (const d of docs) {
    if (!isMain(d) || audienceOf(d) !== audience) continue;
    const key = keyOf(companyOf(d));
    if (held.has(key)) continue;
    const g = groups.get(key) ?? { name: companyOf(d), ranked: [], notCounted: 0 };
    if (d.score.ranked) g.ranked.push(d);
    else g.notCounted++;
    groups.set(key, g);
  }
  const rows: CompanyRow<D>[] = [];
  for (const [key, g] of groups) {
    if (!g.ranked.length) continue;
    const sets = new Map<string, CompanySet<D>>();
    for (const d of g.ranked) {
      const region = tidy(d.applies_to) || null;
      const k = `${keyOf(d.company)}|${keyOf(region ?? "")}`;
      const s: CompanySet<D> = sets.get(k) ?? { key: k, product: tidy(d.company), region, docs: [], score: 0, only: null };
      s.docs.push(d);
      sets.set(k, s);
    }
    const list = [...sets.values()].map((s) => {
      const kinds = new Set(s.docs.map((d) => d.doc_type));
      const docsInOrder = [...s.docs].sort((a, b) => (a.doc_type === b.doc_type ? b.score.value - a.score.value : a.doc_type === "terms" ? -1 : 1));
      return { ...s, docs: docsInOrder, score: meanScore(s.docs.map((d) => d.score.value)), only: kinds.size === 1 ? [...kinds][0] : null };
    });
    // Each set in the open row: highest first, then by product, then the version for everyone before a regional one.
    list.sort((a, b) => b.score - a.score || a.product.localeCompare(b.product, "en-GB") || (a.region ?? "").localeCompare(b.region ?? "", "en-GB"));
    const clarities = list.map((s) => s.docs.map((d) => d.clarity).filter((c): c is number => c != null));
    const products = [...new Set(list.map((s) => s.product))].sort((a, b) => a.localeCompare(b, "en-GB"));
    rows.push({
      id: `company:${key}`,
      key,
      company: g.name,
      title: null,
      doc_type: "terms",
      service_kind: audience === "business" ? "business" : null,
      score: { value: meanOfMeans(list.map((s) => s.docs.map((d) => d.score.value))), ranked: true },
      clarity: clarities.some((c) => c.length) ? meanOfMeans(clarities) : null,
      sets: list,
      // The brands under the name: its other products, never the company's own name (the Reviewer, 1 Jan 2027).
      brands: products.filter((p) => keyOf(p) !== key),
      low: Math.min(...list.map((s) => s.score)),
      high: Math.max(...list.map((s) => s.score)),
      notCounted: g.notCounted,
    });
  }
  return placeAll(rows);
}

// Where a document's company sits on the board, for the same viewer. None for a document the board does not count.
export function companyPlaceOf(board: Placed<CompanyRow>[], id: string) {
  const row = board.find((r) => r.sets.some((s) => s.docs.some((d) => d.id === id)));
  return row ? { name: row.company, rank: row.rank, shared: row.shared, of: board.length } : null;
}

// A company with both Gambling or Adult documents and ordinary ones. Its row shows to someone who may not see Gambling
// or Adult only once a person has looked at its ordinary documents (board_checks), so a misfiled document never puts a
// gambling business on the public board. A look covers the ordinary documents it saw: one more, or one fewer, and the
// company waits for a new look. Read with the server key only: the public key never learns which companies these are.
export type CheckDoc = { id: string; company: string; board_parent?: string | null; industry: string | null; kind?: string | null; slug?: string; title?: string | null; doc_type?: string | null };
export type BoardCheck = { company: string; docs: string[] };
export type Mixed = { key: string; name: string; ordinary: CheckDoc[]; signedInOnly: CheckDoc[]; looked: boolean };

export function mixedCompanies(docs: CheckDoc[], checks: BoardCheck[]): Mixed[] {
  const groups = new Map<string, { name: string; ordinary: CheckDoc[]; signedInOnly: CheckDoc[] }>();
  for (const d of docs) {
    if (!isMain(d) || isHidden(d.industry)) continue;
    const key = keyOf(companyOf(d));
    const g = groups.get(key) ?? { name: companyOf(d), ordinary: [], signedInOnly: [] };
    (isSignedInOnly(d.industry) ? g.signedInOnly : g.ordinary).push(d);
    groups.set(key, g);
  }
  const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
  return [...groups.entries()]
    .filter(([, g]) => g.ordinary.length && g.signedInOnly.length)
    .map(([key, g]) => ({ key, ...g, looked: checks.some((c) => c.company === key && same(c.docs, g.ordinary.map((d) => d.id))) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
}

// The companies held off the board for someone who may not see Gambling or Adult.
export const heldKeys = (mixed: Mixed[]) => new Set(mixed.filter((m) => !m.looked).map((m) => m.key));

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

// What the board needs from the server key: every finished, published document's company and industry, and the looks.
export async function loadMixed(db: Db): Promise<Mixed[]> {
  const [{ data: docs, error }, { data: checks, error: e2 }] = await Promise.all([
    db.from("documents").select("id, slug, company, title, doc_type, board_parent, industry, kind").eq("status", "done").eq("awaiting_check", false),
    db.from("board_checks").select("company, docs"),
  ]);
  if (error || e2 || !docs) throw error ?? e2 ?? new Error("No documents.");
  return mixedCompanies(docs as CheckDoc[], (checks ?? []) as BoardCheck[]);
}
