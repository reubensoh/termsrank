import { indexNowKey } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

// IndexNow's proof that the pages we name are ours: the key, as plain text, from the INDEXNOW_KEY setting. With no
// key set, there is no file.
export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
