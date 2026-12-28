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

export async function countView(documentId: string) {
  await serverClient().rpc("count_view", { p_document_id: documentId });
}

// A share counts by the same rules as a view, and only for a page that may be shared (the PO, 28 Dec 2026). It
// stores the document and the day, never who shared it or where.
export async function countShare(documentId: string) {
  await serverClient().rpc("count_share", { p_document_id: documentId });
}
