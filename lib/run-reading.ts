import { countWords, fetchDocument, Refused } from "./fetch-doc";
import { readDocument } from "./reading";
import { serverClient } from "./supabase/server";
import { MODEL, PROMPT_VERSION } from "./versions";
import { READINGS_OFF, readingsOn } from "./readings-switch";
import { PERSON_ONLY } from "./industries";

// Fetch, read, check quotes, save. Runs on the server after the response is sent.
export async function runReading(documentId: string, url: string, pasted?: string) {
  const db = serverClient();
  try {
    if (!readingsOn()) throw new Refused(READINGS_OFF);
    await db.from("documents").update({ status: "reading", error: null }).eq("id", documentId);

    const page = pasted ? { url, title: "", text: pasted, words: countWords(pasted) } : await fetchDocument(url);
    await db.from("document_texts").upsert({ document_id: documentId, body: page.text });

    const reading = await readDocument(page.text, url);
    console.log("reading", url, reading.usage.input_tokens, reading.usage.output_tokens);

    await db.from("points").delete().eq("document_id", documentId);
    const { error } = await db.from("points").insert(reading.points.map((p) => ({ document_id: documentId, ...p })));
    if (error) throw error;

    // A reading never moves a document out of an industry only a person sets (Government, Held). A person does that,
    // in /admin.
    const { data: before } = await db.from("documents").select("industry").eq("id", documentId).maybeSingle();
    const industry = (PERSON_ONLY as readonly string[]).includes(before?.industry ?? "") ? before!.industry : reading.industry;

    const company = reading.company.trim();
    let title = reading.title.trim() || page.title;
    if (company && title.toLowerCase().startsWith(company.toLowerCase())) title = title.slice(company.length).replace(/^[\s:|-]+/, "") || title;
    await db
      .from("documents")
      .update({
        status: "done",
        company,
        title,
        doc_type: reading.doc_type,
        service_kind: reading.service_kind,
        industry,
        own_date: reading.own_date,
        clarity: reading.clarity,
        other_docs: reading.other_docs,
        model: MODEL,
        prompt_version: PROMPT_VERSION,
        word_count: page.words,
        read_at: new Date().toISOString(),
      })
      .eq("id", documentId);
  } catch (e) {
    console.error("reading failed", url, e);
    const message = e instanceof Refused ? e.message : "The reading did not finish. Try again later.";
    await db.from("documents").update({ status: "failed", error: message }).eq("id", documentId);
  }
}
