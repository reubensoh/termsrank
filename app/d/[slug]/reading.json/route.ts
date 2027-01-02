import { publicReading, readingJson } from "@/lib/public-reading";

// One reading as JSON, for anyone who wants to reuse or check our work (the PO, 2 Jan 2027). It always acts as a
// signed-out visitor: never Gambling, Adult, held, unfinished or waiting for a check.
const HEADERS = { "cache-control": "public, max-age=0, s-maxage=600", "access-control-allow-origin": "*" };

export async function GET(_: Request, { params }: RouteContext<"/d/[slug]/reading.json">) {
  const { slug } = await params;
  const r = await publicReading(slug);
  if (!r) return Response.json({ error: "not found" }, { status: 404, headers: HEADERS });
  return Response.json(readingJson(r), { headers: HEADERS });
}
