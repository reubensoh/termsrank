import { runChangeCheck } from "@/lib/change-check";
import { recheckOld } from "@/lib/not-read";
import { readingsOn } from "@/lib/readings-switch";
import { serverClient } from "@/lib/supabase/server";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Called once a day by Vercel Cron (vercel.json), which sends the project's CRON_SECRET. Nothing runs without it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  // Sites that block our reader are checked again once their check is a week old, so the home page's short list,
  // which never waits on another site, stays current. This reads robots and reservation files only: no AI, no cost.
  const notRead = await recheckOld(serverClient()).catch(() => 0);
  if (!readingsOn()) return Response.json({ off: true, notRead });
  return Response.json({ ...(await runChangeCheck()), notRead });
}
