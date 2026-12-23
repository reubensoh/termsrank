import type { SupabaseClient } from "@supabase/supabase-js";
import { PLACES } from "./region";

// Where a document is meant for, found without a person and without an AI (the PO, 23 Dec 2026). A company that puts
// its terms under a country's address, such as grab.com/sg/, and writes them around that country, wrote them for
// people there. Both must agree: the address alone can mean only a language, and the text alone can name a place only
// for its law or its courts. A region the document's own words prove, or a person sets, always comes first.

const NAMES = [...new Set(Object.values(PLACES))];
const codeOf = (place: string) => Object.entries(PLACES).find(([k, v]) => v === place && k !== "uk")?.[0] ?? null;

// Short forms, matched in capitals only, so "us" the word never counts.
const SHORT: Record<string, RegExp> = {
  "United States": /\b(?:US|USA|U\.S\.(?:A\.)?)(?=\W|$)/g,
  "United Kingdom": /\b(?:UK|U\.K\.)(?=\W|$)/g,
  "European Union": /\bEU\b/g,
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");

// How often the text names each place.
export function placeCounts(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of NAMES) {
    const long = text.match(new RegExp(`\\b${escape(name)}\\b`, "gi"))?.length ?? 0;
    const short = SHORT[name] ? (text.match(SHORT[name])?.length ?? 0) : 0;
    if (long + short) counts[name] = long + short;
  }
  return counts;
}

// Every country the address names: its country domain, a two letter path part such as /sg/ or /my/, a language and
// country pair such as /en-sg/, or a country in its parameters. Two letters that are often a word count here too, since
// the text must agree.
export function addressPlaces(url: string): string[] {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return [];
  }
  const found: string[] = [];
  const tld = u.hostname.toLowerCase().split(".").at(-1) ?? "";
  if (PLACES[tld]) found.push(PLACES[tld]);
  for (const seg of u.pathname.toLowerCase().split("/")) {
    const pair = seg.match(/^[a-z]{2}[-_]([a-z]{2})$/)?.[1];
    if (pair && PLACES[pair]) found.push(PLACES[pair]);
    else if (seg.length === 2 && PLACES[seg]) found.push(PLACES[seg]);
  }
  for (const [key, value] of u.searchParams) {
    const v = value.toLowerCase();
    if (["country", "region", "cc", "gl"].includes(key.toLowerCase()) && PLACES[v]) found.push(PLACES[v]);
    const pair = v.match(/^[a-z]{2}[-_]([a-z]{2})$/)?.[1];
    if (["locale", "lang", "hl"].includes(key.toLowerCase()) && pair && PLACES[pair]) found.push(PLACES[pair]);
  }
  return [...new Set(found)];
}

// The text must name the address's country at least this often, and in this share of all the places it names.
export const MIN_MENTIONS = 3;
export const MIN_SHARE = 2 / 3;

// The one place the address and the text agree on, or nothing.
export function regionFromAddress(url: string, text: string): string | null {
  const places = addressPlaces(url);
  if (places.length !== 1) return null;
  const counts = placeCounts(text);
  const mine = counts[places[0]] ?? 0;
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  return mine >= MIN_MENTIONS && mine >= all * MIN_SHARE ? places[0] : null;
}

// The flag and short code of each place in a region, for the tables and the top of a document's page. A place with no
// country code, or one we do not know, has no flag: its name still shows in words.
const SHORT_NAME: Record<string, string> = { gb: "UK" };
const LONG: Record<string, string> = { us: "United States", usa: "United States", uk: "United Kingdom", eu: "European Union", eea: "" };
export type Flag = { flag: string; code: string; name: string };
export function flagsOf(where: string | null | undefined): Flag[] {
  if (!where) return [];
  return where
    .split(",")
    .map((p) => p.trim().replace(/^the /i, ""))
    .map((p) => LONG[p.toLowerCase().replace(/\./g, "")] ?? p)
    .map((p) => NAMES.find((n) => n.toLowerCase() === p.toLowerCase()) ?? "")
    .map((name) => ({ name, code: name ? codeOf(name) : null }))
    .filter((p): p is { name: string; code: string } => !!p.code)
    .map(({ name, code }) => ({
      name,
      code: SHORT_NAME[code] ?? code.toUpperCase(),
      flag: String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)),
    }));
}

// The nightly job: documents with no region, whose address names a country, are checked against the text we hold.
// No AI and no fetch: it reads only our own copy. Never touches a region a person set.
export const REGION_AT_ONCE = 30;
export async function regionsFromAddresses(db: SupabaseClient) {
  const { data, error } = await db.from("documents").select("id, url, region_by").eq("status", "done").is("applies_to", null);
  if (error) throw new Error(`Region check failed: ${error.message}`);
  const due = (data ?? []).filter((d) => d.region_by !== "person" && addressPlaces(d.url).length === 1).slice(0, REGION_AT_ONCE);
  let set = 0;
  for (const d of due) {
    const { data: held } = await db.from("document_texts").select("body").eq("document_id", d.id).maybeSingle();
    const place = held?.body ? regionFromAddress(d.url, String(held.body)) : null;
    if (!place) continue;
    await db
      .from("documents")
      .update({ applies_to: place, region_by: "reader", region_quote: null, region_flag: null, region_suggested: null })
      .eq("id", d.id)
      .is("applies_to", null)
      .or("region_by.is.null,region_by.neq.person");
    set++;
  }
  return set;
}
