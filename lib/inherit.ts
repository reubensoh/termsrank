import { score, type DocType, type Label } from "./questions";
import { isVisible, namesOf, type Linkable } from "./sub-documents";

// A preview, for admins only (the PO, 27 Dec 2026): an add-on's score with the points it leaves unsaid taken from the
// documents it names. Nothing here is shown to the public or ranked. Labels are never changed: each point keeps the
// label one reading gave one document, and says which document that was.
//
// The rule: the add-on's own label stands wherever it found the point. Where it found nothing, the label comes from
// the first document it names that did, of the same kind (terms with terms, privacy with privacy). A more specific
// document comes first: another add-on before a main document. Then what those name, two steps at most.
export type WithPoints = Linkable & { points?: { n: number; label: Label }[] | null };
export type FilledPoint = { n: number; own: Label; label: Label; from: WithPoints | null; others: { doc: WithPoints; label: Label }[] };

const labelOf = (d: WithPoints, n: number): Label => (d.points ?? []).find((p) => p.n === n)?.label ?? "X";
const said = (l: Label) => l !== "X" && l !== "U";
const MAX_STEPS = 2;

// The documents an add-on leans on, in the order they are asked, each once, never itself.
export function leansOn(addOn: WithPoints, docs: WithPoints[]): WithPoints[] {
  const visible = docs.filter((d) => isVisible(d, false));
  const order: WithPoints[] = [];
  const seen = new Set<WithPoints>([addOn]);
  let level: WithPoints[] = [addOn];
  for (let step = 0; step < MAX_STEPS && level.length; step++) {
    const next = level
      .flatMap((d) => namesOf(d, visible).flatMap((m) => (m.doc ? [m.doc] : [])))
      .filter((d) => d.doc_type === addOn.doc_type && !seen.has(d) && (seen.add(d), true));
    // Another add-on is more specific than a main document, so it is asked first. Otherwise the order named.
    next.sort((a, b) => Number(!a.kind || a.kind === "main") - Number(!b.kind || b.kind === "main"));
    order.push(...next);
    level = next;
  }
  return order;
}

export function preview(addOn: WithPoints, docs: WithPoints[]) {
  const type = addOn.doc_type as DocType;
  const parents = leansOn(addOn, docs);
  const points: FilledPoint[] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const own = labelOf(addOn, n);
    const others = parents.map((doc) => ({ doc, label: labelOf(doc, n) })).filter((o) => said(o.label));
    if (own !== "X") return { n, own, label: own, from: null, others };
    const first = others[0];
    return { n, own, label: first ? first.label : own, from: first ? first.doc : null, others };
  });
  return {
    parents,
    points,
    alone: score(type, points.map((p) => ({ n: p.n, label: p.own }))),
    filled: score(type, points.map((p) => ({ n: p.n, label: p.label }))),
    // A point where a document it names gives a different label from the add-on's own. The rule keeps the add-on's,
    // but where the documents do not say which one wins, a person must read both.
    differs: points.filter((p) => p.own !== "X" && p.others.some((o) => o.label !== p.own)).map((p) => p.n),
  };
}

