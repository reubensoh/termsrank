import { connection } from "next/server";
import { feedXml, publicList } from "@/lib/feed";

// The newest readings as an RSS feed (the PO, 2 Jan 2027). Made when asked, never at build time.
export async function GET() {
  await connection();
  return new Response(feedXml(await publicList()), {
    headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=600" },
  });
}
