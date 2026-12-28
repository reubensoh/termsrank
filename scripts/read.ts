// Reads links from the command line, three at a time.
// Usage: npx tsx --tsconfig scripts/tsconfig.json --env-file=.env.local scripts/read.ts https://… https://…
import { createClient } from "@supabase/supabase-js";
import { runReading } from "../lib/run-reading";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);

async function one(link: string) {
  const url = new URL(link);
  const host = url.hostname.replace(/^www\./, "");
  const tail = url.pathname.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(-40) || "home";
  const slug = `${host}-${tail}`.toLowerCase().slice(0, 80) + "-" + Math.random().toString(36).slice(2, 6);
  const { data: row, error } = await db.from("documents").insert({ slug, url: url.toString(), company: host }).select("id").single();
  if (error || !row) return console.log("skipped", link, error?.message);
  await runReading(row.id, url.toString());
  const { data } = await db.from("documents").select("status, error, company").eq("id", row.id).single();
  console.log(data?.status, data?.company, data?.error ?? "", link);
}

async function main() {
  const links = process.argv.slice(2);
  for (let i = 0; i < links.length; i += 3) await Promise.all(links.slice(i, i + 3).map(one));
}
main();
