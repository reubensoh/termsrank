import { recheckOld } from "@/lib/not-read";
import { recordPlaces } from "@/lib/places";
import { regionsFromAddresses } from "@/lib/region-address";
import { readingsOn } from "@/lib/readings-switch";
import { serverClient } from "@/lib/supabase/server";
import { readWaiting } from "@/lib/read-waiting";
import { deleteOrphans } from "@/lib/delete-unseen";
import { syncIndexNow } from "@/lib/indexnow";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Called once a day by Vercel Cron (vercel.json), which sends the project's CRON_SECRET. Nothing runs without it.
// It no longer fetches any company's terms or reads them again (the PO, 2 Jan 2027): a reading is refreshed only when
// a person asks for it. The address keeps its old name so the schedule and its secret stay as they are.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  // The day's places first, before anything else can change a score, and whether readings are on or off.
  // A failure here never stops the rest of the night's work.
  const places = await recordPlaces().catch(() => null);
  // Sites that block our reader are checked again once their check is a week old, so the home page's short list,
  // which never waits on another site, stays current. This reads robots and reservation files only: no AI, no cost.
  const notRead = await recheckOld(serverClient()).catch(() => 0);
  // Regions from the address and the text we hold (lib/region-address.ts): no AI, no fetch.
  const regions = await regionsFromAddresses(serverClient()).catch(() => 0);
  // Readings only a deleted account could see, left by accounts deleted before 28 Dec 2026: no AI, no cost.
  const orphans = await deleteOrphans(serverClient()).catch(() => null);
  // Whatever changed in public view today and was not yet sent to search engines (IndexNow): our own addresses only.
  const indexNow = await syncIndexNow().catch(() => null);
  if (!readingsOn()) return Response.json({ off: true, places, notRead, regions, orphans, indexNow });
  // Readings that wait for the AI's spending limit go first, up to six, in case the limit has reset (26 Dec 2026).
  const waiting = await readWaiting().catch(() => null);
  return Response.json({ waiting, places, notRead, regions, orphans, indexNow });
}
