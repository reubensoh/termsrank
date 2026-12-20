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
