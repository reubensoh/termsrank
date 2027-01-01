import { createHash } from "node:crypto";
import { busyNow } from "./busy";
import { fetchDocument } from "./fetch-doc";
import { isHidden } from "./industries";
import { leftOut } from "./left-out";
import { replacementOf } from "./replacement-of";
import { runReading } from "./run-reading";
import { siteLinksTo } from "./site-links";
import { serverClient } from "./supabase/server";

// The change check (the PO, 22 Dec 2026, no cap for now: the spend is watched instead). Once a day, a seventh of the
// published documents have their page fetched again, so each is checked once a week. Fetching costs no AI. Only a page
// whose text really changed is read again, and its old reading is kept as an earlier version. Pasted documents are
// never fetched, and a site that refused our reader is never asked again here.
export const CHECK_DAYS = 7;
export const AT_ONCE = 3;
// Fewer changed sentences than this is a date, a counter or a banner, not a new version.
export const MEANINGFUL = 3;
// Stop starting new checks after this, so the run ends inside the time a request may take.
export const BUDGET_MS = 240_000;

const day = (now: Date) => Math.floor((now.getTime() + 8 * 3_600_000) / 86_400_000) % CHECK_DAYS; // Singapore days
export const dueOn = (id: string, now: Date) => parseInt(createHash("sha1").update(id).digest("hex").slice(0, 8), 16) % CHECK_DAYS === day(now);

const sentences = (text: string) =>
  new Set(
    text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim())
      .filter((s) => s.split(" ").length >= 4),
  );

// How many sentences one text has that the other does not, both ways.
export function changedSentences(before: string, after: string) {
  const a = sentences(before);
  const b = sentences(after);
  let n = 0;
  for (const s of a) if (!b.has(s)) n++;
  for (const s of b) if (!a.has(s)) n++;
  return n;
}

type Doc = {
  id: string;
  url: string;
  industry: string | null;
  paste_count: number;
  site_refused: boolean | null;
  reading_started_at: string | null;
  created_by?: string | null;
  member_key?: string | null;
  swap_back_version?: string | null;
  swap_back_times?: number | null;
};
export const mayCheck = (d: Doc) => d.paste_count === 0 && !d.site_refused && !isHidden(d.industry) && !leftOut(d.url) && !busyNow(d);

export type CheckResult = { due: number; checked: number; changed: number; failed: number; swappedBack: number };

type Db = ReturnType<typeof serverClient>;

// An earlier version of this document whose text matches the page now: the site is showing an older text again.
export async function earlierVersion(db: Db, id: string, text: string): Promise<string | null> {
  const { data } = await db.from("document_versions").select("id, body").eq("document_id", id);
  return ((data ?? []) as { id: string; body: string }[]).find((v) => changedSentences(String(v.body), text) < MEANINGFUL)?.id ?? null;
}

export async function runChangeCheck(now = new Date(), clock = () => Date.now()): Promise<CheckResult> {
  const start = clock();
  const db = serverClient();
  const { data, error } = await db
    .from("documents")
    .select("id, url, industry, paste_count, site_refused, reading_started_at, created_by, member_key, swap_back_version, swap_back_times")
    .eq("status", "done")
    .eq("awaiting_check", false);
  if (error) throw new Error(`Change check failed: ${error.message}`);
  const { data: admins } = await db.from("admins").select("user_id");
  const isAdmin = new Set((admins ?? []).map((a) => a.user_id));
  // A member's link, not an admin's: its new version is published on its own only if the site still links to it.
  const members = (d: Doc) => !!d.member_key || (!!d.created_by && !isAdmin.has(d.created_by));
  const due = (data ?? []).filter((d) => mayCheck(d) && dueOn(d.id, now));
  const result: CheckResult = { due: due.length, checked: 0, changed: 0, failed: 0, swappedBack: 0 };

  const one = async (d: Doc) => {
    try {
      const page = await fetchDocument(d.url);
      const { data: held } = await db.from("document_texts").select("body").eq("document_id", d.id).maybeSingle();
      result.checked++;
      if (!held?.body) return;
      if (changedSentences(String(held.body), page.text) < MEANINGFUL) {
        // The live text is back: a swap is no longer in a row. Its date and version stay as the record.
        if (d.swap_back_times) await db.from("documents").update({ swap_back_times: 0 }).eq("id", d.id);
        return;
      }
      // A newer version replaces this one: its page holds that version now.
      if (await replacementOf(db, d.id)) return;
      // The page shows an earlier version we hold (1 Jan 2027: a site can serve two texts under one date). Nothing is
      // read or published: a person decides, and keeps the live reading unless the swap has settled.
      const seen = await earlierVersion(db, d.id, page.text);
      if (seen) {
        result.swappedBack++;
        const times = d.swap_back_version === seen ? (d.swap_back_times ?? 0) + 1 : 1;
        await db.from("documents").update({ swap_back_at: now.toISOString(), swap_back_version: seen, swap_back_times: times }).eq("id", d.id);
        console.log("change check: an earlier version is showing again, held for a person", d.url);
        return;
      }
      result.changed++;
      // The page changed. If a member added it and its site no longer links to it, the new version waits for a person
      // instead of going live (the PO, 27 Dec 2026): the page may now hold someone else's words.
      const hold = members(d) && !(await siteLinksTo(page.url || d.url));
      if (hold) console.log("change check: no longer linked from its site, held", d.url);
      await runReading(d.id, d.url, page.text, { again: true, changed: true, fetched: true, ...(hold ? { awaiting: true } : {}) });
    } catch (e) {
      result.failed++;
      console.error("change check", d.url, e);
    }
  };
  for (let i = 0; i < due.length && clock() - start < BUDGET_MS; i += AT_ONCE) await Promise.all(due.slice(i, i + AT_ONCE).map(one));
  return result;
}
