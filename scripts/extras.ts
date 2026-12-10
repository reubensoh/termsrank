// Fills in clarity and other documents for readings made before those existed.
// Reads from the saved text. Labels and scores are left exactly as they are.
// Usage: npx tsx --env-file=.env.local scripts/extras.ts
import { createClient } from "@supabase/supabase-js";
import { readDocument } from "../lib/reading";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);

async function one(doc: { id: string; url: string; company: string }) {
  try {
    const { data } = await db.from("document_texts").select("body").eq("document_id", doc.id).single();
    if (!data) return console.log("no text", doc.company);
    const r = await readDocument(data.body, doc.url);
    await db.from("documents").update({ clarity: r.clarity, other_docs: r.other_docs }).eq("id", doc.id);
    console.log("ok", doc.company, r.clarity, r.other_docs.length);
  } catch (e) {
    console.log("failed", doc.company, String(e).slice(0, 80));
  }
}

async function main() {
  const { data } = await db.from("documents").select("id, url, company").eq("status", "done").is("clarity", null);
  const docs = data ?? [];
  for (let i = 0; i < docs.length; i += 5) await Promise.all(docs.slice(i, i + 5).map(one));
}
main();
