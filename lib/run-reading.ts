import { countWords, fetchDocument, Refused, SiteRefused } from "./fetch-doc";
import { clarity, measure } from "./clarity";
import { cleanText } from "./html";
import { leftOut } from "./left-out";
import { readDocument } from "./reading";
import { serverClient } from "./supabase/server";
import { MODEL, PROMPT_VERSION } from "./versions";
import { READINGS_OFF, readingsOn } from "./readings-switch";
import { PERSON_ONLY } from "./industries";

// Fetch, read, check quotes, save. Runs on the server after the response is sent.
// "again" re-reads a finished document, from text we hold or from its page: it stays on show while it is read, and a
// failure leaves the old reading as it was (the failure is thrown to the caller instead).
// "awaiting" marks a tester's pasted text, which waits for an admin. Once a site refuses us, that stays recorded.
export async function runReading(documentId: string, url: string, pasted?: string, opts: { again?: boolean; awaiting?: boolean } = {}) {
  const db = serverClient();
  try {
    if (!readingsOn()) throw new Refused(READINGS_OFF);
    if (leftOut(url)) throw new Refused("We cannot read that address.");
    if (pasted) pasted = cleanText(pasted);
    if (!opts.again) await db.from("documents").update({ status: "reading", error: null }).eq("id", documentId);

    const page = pasted ? { url, title: "", text: pasted, words: countWords(pasted) } : await fetchDocument(url);

    const reading = await readDocument(page.text, url);
    console.log("reading", url, reading.usage.input_tokens, reading.usage.output_tokens);

    // A reading never moves a document out of an industry only a person sets (Government, Held). A person does that,
    // in /admin. A public body's own document is Held, and the reader's industry answer is not used (counsel,
    // a6b68adbe, Q3 condition 1). save_reading checks the person-set industry again under its row lock.
    const { data: before } = await db.from("documents").select("industry").eq("id", documentId).maybeSingle();
    const personSet = (PERSON_ONLY as readonly string[]).includes(before?.industry ?? "");
    const industry = personSet ? before!.industry : reading.public_body ? "Held" : reading.industry;

    // Clarity is measured from the text, never taken from the AI (the PO, 19 Dec).
    const measures = measure(page.text);
    const clear = clarity(measures);

    const company = reading.company.trim();
    let title = reading.title.trim() || page.title;
    if (company && title.toLowerCase().startsWith(company.toLowerCase())) title = title.slice(company.length).replace(/^[\s:|-]+/, "") || title;

    // One transaction: the text, the document, its industry and its points change together or not at all (Q3
    // condition 3). When the text differs from the one we hold, the old version is kept.
    const { error } = await db.rpc("save_reading", {
      p_document_id: documentId,
      p_doc: {
        company,
        title,
        doc_type: reading.doc_type,
        service_kind: reading.service_kind,
        industry,
        recourse: reading.recourse,
        own_date: reading.own_date,
        effective_on: reading.effective_on,
        awaiting_check: opts.awaiting === true,
        clarity: Math.round(clear.score),
        other_docs: reading.other_docs,
        model: MODEL,
        prompt_version: PROMPT_VERSION,
        word_count: page.words,
      },
      p_points: reading.points.map((p) => ({ ...p, raised_by_rule: p.n === 7 && reading.raised })),
      p_body: page.text,
    });
    if (error) throw error;
    // The sums behind the score, for its page. Shown only, never ranked, so a failure here is no failed reading.
    await db.from("documents").update({ clarity_measures: measures }).eq("id", documentId);
  } catch (e) {
    console.error("reading failed", url, e);
    if (opts.again) throw e;
    const message = e instanceof Refused ? e.message : "The reading did not finish. Try again later.";
    await db.from("documents").update({ status: "failed", error: message, ...(e instanceof SiteRefused ? { site_refused: true } : {}) }).eq("id", documentId);
  }
}
