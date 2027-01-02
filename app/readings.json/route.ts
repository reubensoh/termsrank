import { connection } from "next/server";
import { listJson, publicList } from "@/lib/feed";

// Every public reading as a JSON list, for anyone who wants to reuse or check our work (the PO, 2 Jan 2027).
export async function GET() {
  await connection();
  return Response.json(listJson(await publicList()), {
    headers: { "cache-control": "public, max-age=0, s-maxage=600", "access-control-allow-origin": "*" },
  });
}
