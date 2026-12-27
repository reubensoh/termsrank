import { meanOfMeans } from "./rounding";
import { isMain, placeAll, type Placed, type Scored } from "./league";

// Parent companies, by the average score of their services' terms. A parent needs two services or more, and the
// table needs three parents or more, or it says too little to show.
export const MIN_SERVICES = 2;
export const MIN_PARENTS = 3;

type Doc = Scored & { parent?: string | null };
export type ParentRow = Scored & { services: string[] };

export function parentTable(docs: Doc[]): Placed<ParentRow>[] {
  const families = new Map<string, { name: string; services: Map<string, { name: string; scores: number[] }> }>();
  for (const d of docs) {
    // Main documents only (28 Dec 2026): a service's add-ons never move its parent's average.
    if (d.doc_type !== "terms" || !d.score.ranked || !isMain(d)) continue;
    const name = (d.parent ?? "").trim() || d.company.trim();
    const family = families.get(name.toLowerCase()) ?? { name, services: new Map() };
    const service = family.services.get(d.company.trim().toLowerCase()) ?? { name: d.company.trim(), scores: [] };
    service.scores.push(d.score.value);
    family.services.set(d.company.trim().toLowerCase(), service);
    families.set(name.toLowerCase(), family);
  }
  const rows = [...families.values()]
    .filter((f) => f.services.size >= MIN_SERVICES)
    .map((f): ParentRow => {
      const services = [...f.services.values()];
      // The average of each service's average, rounded once at the end (lib/rounding.ts).
      const value = meanOfMeans(services.map((s) => s.scores));
      return { id: f.name, company: f.name, title: null, doc_type: "terms", service_kind: null, score: { value, ranked: true }, services: services.map((s) => s.name).sort() };
    });
  return rows.length >= MIN_PARENTS ? placeAll(rows) : [];
}
