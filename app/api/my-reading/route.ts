import { NextResponse } from "next/server";
import { myReading } from "@/lib/my-reading";
import { getViewer } from "@/lib/supabase/server";

// The corner box's status check: the signed-in member's own reading, and nobody else's. Never cached, never counted
// as a view, a share or for Trending.
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store", "x-robots-tag": "noindex" };

export async function GET() {
  const viewer = await getViewer();
  const box = viewer ? await myReading(viewer.id) : null;
  return NextResponse.json({ box }, { headers: NO_STORE });
}
