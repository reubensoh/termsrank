import { loadContent, tableFromFile, toCsv } from "@/lib/content";
import { singaporeDay } from "@/lib/numbers";
import { getViewer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// One table of the content page as a CSV file, for admins only. Anyone else gets "not found", as if it isn't there.
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const viewer = await getViewer();
  const key = tableFromFile((await params).file);
  if (!viewer?.isAdmin || !key) return new Response("Not found", { status: 404 });
  const table = (await loadContent()).find((t) => t.key === key)!;
  const name = `termsrank-${(await params).file.replace(/\.csv$/, "")}-${singaporeDay(new Date().toISOString())}.csv`;
  return new Response(toCsv(table), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
