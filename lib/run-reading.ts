import { countWords, fetchDocument, Refused } from "./fetch-doc";
import { readDocument } from "./reading";
import { serverClient } from "./supabase/server";
import { MODEL, PROMPT_VERSION } from "./versions";
import { READINGS_OFF, readingsOn } from "./readings-switch";
import { PERSON_ONLY } from "./industries";

// Fetch, read, check quotes, save. Runs on the server after the response is sent.
// "again" re-reads a finished document from text we hold: it stays on show while it is read, and a failure leaves
// the old reading as it was (the failure is thrown to the caller instead).
export async function runReading(documentId: string, url: string, pasted?: string, opts: { again?: boolean } = {}) {
  const db = serverClient();
  try {
    if (!readingsOn()) throw new Refused(READINGS_OFF);
    if (!opts.again) await db.from("documents").update({ status: "reading", error: null }).eq("id", documentId);

    const page = pasted ? { url, title: "", text: pasted, words: countWords(pasted) } : await fetchDocument(url);
    await db.from("document_texts").upsert({ document_id: documentId, body: page.text });

    const reading = await readDocument(page.text, url);
    console.log("reading", url, reading.usage.input_tokens, reading.usage.output_tokens);

    // A reading never moves a document out of an industry only a person sets (Government, Held). A person does that,
    // in /admin. A public body's own document is Held, and the reader's industry answer is not used (counsel,
    // a6b68adbe, Q3 condition 1).
    const { data: before } = await db.from("documents").select("industry").eq("id", documentId).maybeSingle();
    const personSet = (PERSON_ONLY as readonly string[]).includes(before?.industry ?? "");
    const industry = personSet ? before!.industry : reading.public_body ? "Held" : reading.industry;

    // The industry is written before the new points, never after (Q3 condition 3), so a Held document is hidden
    // before anything new about it is stored.
    const first = await db.from("documents").update({ industry, recourse: reading.recourse }).eq("id", documentId);
    if (first.error) throw first.error;

    await db.from("points").delete().eq("document_id", documentId);
    const { error } = await db
      .from("points")
      .insert(reading.points.map((p) => ({ document_id: documentId, ...p, raised_by_rule: p.n === 7 && reading.raised })));
    if (error) throw error;

    const company = reading.company.trim();
    let title = reading.title.trim() || page.title;
    if (company && title.toLowerCase().startsWith(company.toLowerCase())) title = title.slice(company.length).replace(/^[\s:|-]+/, "") || title;
    const done = await db
      .from("documents")
      .update({
        status: "done",
        error: null,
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
    if (done.error) throw done.error;
  } catch (e) {
    console.error("reading failed", url, e);
    if (opts.again) throw e;
    const message = e instanceof Refused ? e.message : "The reading did not finish. Try again later.";
    await db.from("documents").update({ status: "failed", error: message }).eq("id", documentId);
  }
}
