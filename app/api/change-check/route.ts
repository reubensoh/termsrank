import { runChangeCheck } from "@/lib/change-check";
import { readingsOn } from "@/lib/readings-switch";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Called once a day by Vercel Cron (vercel.json), which sends the project's CRON_SECRET. Nothing runs without it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not allowed", { status: 401 });
  if (!readingsOn()) return Response.json({ off: true });
  return Response.json(await runChangeCheck());
}
