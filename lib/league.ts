import { score, type DocType, type Label } from "./questions";
import { visitorClient } from "./supabase/server";

export async function loadLeague() {
  const supabase = await visitorClient();
  const { data } = await supabase
    .from("documents")
    .select("id, slug, company, title, doc_type, industry, service_kind, read_at, points(n, label)")
    .eq("status", "done")
    .order("read_at", { ascending: false });
  const docs = (data ?? []).map((d) => ({
    ...d,
    doc_type: d.doc_type as DocType,
    score: score(d.doc_type as DocType, d.points as { n: number; label: Label }[]),
  }));
  const ranked = docs.filter((d) => d.score.ranked).sort((a, b) => b.score.value - a.score.value);
  // Equal scores share a place.
  const table = ranked.map((d) => ({ ...d, rank: 1 + ranked.filter((o) => o.score.value > d.score.value).length }));
  return { docs, table, median: medianOf(table.map((d) => d.score.value)) };
}

export function medianOf(list: number[]) {
  const values = [...list].sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length ? (values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2) : 0;
}

export const kindWords = (t: DocType) => (t === "privacy" ? "Privacy policy" : "Terms of service");

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
