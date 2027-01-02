import { createHash } from "node:crypto";
import { serverClient } from "./supabase/server";

// Robots, link previews and scripts are not readers.
const NOT_A_READER = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|linkedin|telegram|slack|discord|embedly|curl|wget|python|httpclient|headless|lighthouse|vercel/i;

type Headers = { get(name: string): string | null };

// A view counts when a person opens a published document page: never an admin, a robot or a prefetch.
export function countsAsView(h: Headers, viewer: { isAdmin: boolean } | null, doc: { awaiting_check?: boolean | null }) {
  if (viewer?.isAdmin) return false;
  if (doc.awaiting_check) return false;
  if (h.get("next-router-prefetch") || /prefetch/i.test(`${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""}`)) return false;
  const agent = h.get("user-agent") ?? "";
  return agent !== "" && !NOT_A_READER.test(agent);
}

// One person reopening one page within half an hour counts once (the security fixes, 2 Jan 2027: a reload loop could
// put a page on Trending). Held in this server's memory only, as a scramble of the address, browser and page, and
// forgotten after half an hour: nothing about who opened a page is ever stored. Another server may count a reopening
// again; the firewall's rate limits cover a loop.
export const SEEN_FOR = 30 * 60 * 1000;
const SEEN_MAX = 20_000;
const seen = new Map<string, number>();

export function firstOpening(h: Headers, documentId: string, now = Date.now()) {
  const address = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  const key = createHash("sha256").update(`${address}|${h.get("user-agent") ?? ""}|${documentId}`).digest("hex");
  const at = seen.get(key);
  if (at !== undefined && now - at < SEEN_FOR) return false;
  seen.delete(key);
  seen.set(key, now);
  // The oldest go first, so the memory stays small.
  for (const [k, t] of seen) {
    if (seen.size <= SEEN_MAX && now - t < SEEN_FOR) break;
    seen.delete(k);
  }
  return true;
}

export async function countView(documentId: string) {
  await serverClient().rpc("count_view", { p_document_id: documentId });
}

// A share counts by the same rules as a view, and only for a page that may be shared (the PO, 28 Dec 2026). It
// stores the document and the day, never who shared it or where.
export async function countShare(documentId: string) {
  await serverClient().rpc("count_share", { p_document_id: documentId });
}
