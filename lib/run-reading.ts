import { countWords, fetchDocument, HomePage, Refused, SiteRefused } from "./fetch-doc";
import { followLinks } from "./follow-links";
import { clarity, measure } from "./clarity";
import { cleanText } from "./html";
import { leftOut } from "./left-out";
import { nameForLink } from "./sites";
import { siteLinksTo } from "./site-links";
import { APIError } from "@anthropic-ai/sdk";
import { askFacts } from "./region";
import { dropCompany } from "./title";
import { readDocument } from "./reading";
import { findFacts } from "./find-facts";
import { serverClient } from "./supabase/server";
import { MODEL, PROMPT_VERSION } from "./versions";
import { READINGS_OFF, readingsOn } from "./readings-switch";
import { isGovernmentAddress } from "./gov-address";
import { PERSON_ONLY, readerIndustry } from "./industries";
import { addressKey, findByAddress, findSameText, textHash } from "./repeats";
import { drawRow, keepDraw, tokens, type Usage } from "./draws";
import { settle, splits } from "./settle";
import { addToWaiting, anyWaiting, spendLimitReached } from "./wait-list";
import { inBackground, keepArchiveCopy } from "./archive-copy";
import { pingSearch } from "./indexnow";

async function logReading(db: ReturnType<typeof serverClient>, documentId: string, why: "first" | "again" | "change", usage: Usage) {
  try {
    await db.from("reading_log").insert({ document_id: documentId, why, ...tokens(usage) });
  } catch (e) {
    console.error("reading log failed", e);
  }
}

// Fetch, read, check quotes, save. Runs on the server after the response is sent.
// "again" re-reads a finished document, from text we hold or from its page: it stays on show while it is read, and a
// failure leaves the old reading as it was (the failure is thrown to the caller instead).
// "awaiting" marks a tester's pasted text, which waits for an admin. Once a site refuses us, that stays recorded.
// "changed" marked a reading the nightly change check asked for. That check is gone (the PO, 2 Jan 2027), so nothing
// passes it now; it stays so the reading log can still name those older readings.
// "named" is for a link a person who is not an admin added: the company's name comes from its site, and a reading from a
// site nobody has published before waits for an admin (lib/sites.ts).
// "followed" is for a legal page found from a home page's links: its own links are never followed in turn.
export async function runReading(
  documentId: string,
  url: string,
  pasted?: string,
  opts: { again?: boolean; awaiting?: boolean; named?: boolean; followed?: boolean; changed?: boolean; draining?: boolean; fetched?: boolean } = {},
) {
  const db = serverClient();
  try {
    if (!readingsOn()) throw new Refused(READINGS_OFF);
    if (leftOut(url)) throw new Refused("We cannot read that address.");
    if (pasted) pasted = cleanText(pasted);
    // While readings wait for the spending limit to reset, a new one joins the list without calling the AI
    // (the PO, 26 Dec 2026). Reading the list itself ("draining") goes ahead.
    if (!opts.again && !opts.draining && (await anyWaiting(db)) && (await addToWaiting(db, documentId, pasted ?? null, opts))) return;
    if (!opts.again) await db.from("documents").update({ status: "reading", error: null }).eq("id", documentId);

    const page = pasted ? { url, title: "", text: pasted, words: countWords(pasted) } : await fetchDocument(url);

    // The repeat check: a page that took us to an address we hold, or whose text we hold, is not read again. Its link
    // leads to the reading we have, it costs no reading, and it waits for no one (the PO, 21 Dec 2026).
    if (!opts.again) {
      const moved = page.url && addressKey(page.url) !== addressKey(url) ? await findByAddress(db, page.url, documentId) : null;
      const same = moved ?? (typeof page.text === "string" ? await findSameText(db, textHash(page.text), documentId) : null);
      if (same) {
        await db.from("documents").update({ status: "failed", error: null, same_as: same.id }).eq("id", documentId);
        return;
      }
    }

    // Read twice (the PO, 25 Dec 2026): the same text, the same instructions, the same reader, one after the other, so
    // the later readings read the text from the cache. A third reading is made only where the first two differ.
    // A failure in any of them fails the whole reading: one reading alone is never shown.
    const why = opts.changed ? "change" : opts.again ? "again" : "first";
    const roles = ["first", "second", "third"] as const;
    const readings: Awaited<ReturnType<typeof readDocument>>[] = [];
    const readOnce = async () => {
      // A new reading counts as used the moment it is sent, so tokens spent on a reading that then fails are counted
      // too (the security audit, finding 4). An error the API itself returned was not billed, so it is taken back.
      // A reading again is an admin's, and is never counted.
      let marked = false;
      if (!readings.length && !opts.again) {
        const { data: was } = await db.from("documents").select("ai_used").eq("id", documentId).maybeSingle();
        if (!was?.ai_used) {
          await db.from("documents").update({ ai_used: true }).eq("id", documentId);
          marked = true;
        }
      }
      let r: Awaited<ReturnType<typeof readDocument>>;
      try {
        r = await readDocument(page.text, url, "current", MODEL, { cacheText: true });
      } catch (e) {
        if (marked && e instanceof APIError) await db.from("documents").update({ ai_used: false }).eq("id", documentId);
        throw e;
      }
      console.log("reading", roles[readings.length], url, r.usage.input_tokens, r.usage.output_tokens, r.usage.cache_read_input_tokens ?? 0);
      // What each reading costs, kept so the spend can be watched (the PO, 22 Dec 2026). A failure here is no failed reading.
      await logReading(db, documentId, why, r.usage);
      // Every reading is kept, and a reading again never writes over the one before (the PO, 25 Dec 2026).
      await keepDraw(db, drawRow(documentId, r, { role: roles[readings.length], why, model: MODEL, promptVersion: PROMPT_VERSION, text: page.text }));
      readings.push(r);
    };
    await readOnce();
    await readOnce();
    if (splits(readings[0].points, readings[1].points).length) await readOnce();
    const settled = settle(readings.map((r) => r.points));
    // Everything but the eight points comes from the first reading. Point 7's recourse rule was applied in each reading,
    // so whether it raised the label comes from the reading point 7 was taken from.
    const reading = readings[0];
    const sevenFrom = settled[6].from;
    const raised = sevenFrom !== null && readings[sevenFrom].raised;

    // A reading never changes an industry a person chose in /admin, nor moves a document out of Government or Held,
    // nor out of Gambling or Adult (the PO, 31 Dec 2026).
    // A public body's own document from a government web address goes straight to Government (the PO, 28 Dec 2026);
    // from anywhere else it is Held for a person. save_reading checks both again under its row lock.
    // Until the industry_by column exists (its migration runs before this code), fall back to the old read.
    const first = await db.from("documents").select("industry, industry_by, kind_by").eq("id", documentId).maybeSingle();
    const before: { industry: string | null; industry_by?: string | null; kind_by: string | null } | null = first.error
      ? (await db.from("documents").select("industry, kind_by").eq("id", documentId).maybeSingle()).data
      : first.data;
    const personSet = before?.industry_by === "person" || (PERSON_ONLY as readonly string[]).includes(before?.industry ?? "");
    const answer = reading.public_body ? (isGovernmentAddress(page.url || url) ? "Government" : "Held") : reading.industry;
    // Never out of Gambling or Adult on its own: the answer waits for a person (31 Dec 2026).
    const held = personSet ? { industry: before!.industry, suggested: null } : readerIndustry(before?.industry, answer);
    const industry = held.industry;

    // Clarity is measured from the text, never taken from the AI (the PO, 19 Dec).
    const measures = measure(page.text);
    const clear = clarity(measures);

    // A page can say it is anyone's. For a link a visitor added, the name is the one a person gave its site, and a site
    // nobody has published before waits for a person.
    let company = reading.company.trim();
    let awaiting = opts.awaiting === true;
    if (opts.named) {
      const { data: published } = await db.from("documents").select("url, company, status, awaiting_check, read_at").eq("status", "done").eq("awaiting_check", false);
      // The name a person gave the site, when the reader found the same one. A site nobody has published waits for a
      // person unless the name is its own address (22 Dec 2026); one published under other names always waits (30 Dec).
      const named = nameForLink(company, url, published ?? []);
      company = named.company;
      if (named.held) awaiting = true;
      // And it publishes on its own only when the site itself links to the page, from its home page or its legal pages
      // (the PO, 27 Dec 2026). A page the home page led us to is linked already.
      if (!awaiting && !opts.followed && !(await siteLinksTo(page.url || url))) awaiting = true;
    }
    let title = reading.title.trim() || page.title;
    title = dropCompany(company, title);
    // The small call that finds the facts (its kind among them) is asked once, here, and its answer goes to findFacts
    // below. If it fails, findFacts asks again. A document that is not a main one is no longer held: every document is
    // ranked when it says enough (the PO, 28 Dec 2026).
    const facts = await askFacts(page.text, documentId).catch((e) => {
      console.error("facts failed", url, e);
      return null;
    });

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
        industry_suggested: held.suggested,
        recourse: reading.recourse,
        own_date: reading.own_date,
        effective_on: reading.effective_on,
        awaiting_check: awaiting,
        clarity: Math.round(clear.score),
        other_docs: reading.other_docs,
        model: MODEL,
        prompt_version: PROMPT_VERSION,
        word_count: page.words,
      },
      p_points: settled.map((p) => ({ n: p.n, label: p.label, finding: p.finding, quotes: p.quotes, raised_by_rule: p.n === 7 && raised })),
      p_body: page.text,
    });
    if (error) throw error;
    // The sums behind the score, for its page. Shown only, never ranked, so a failure here is no failed reading.
    // The text's fingerprint goes with it, for the repeat check. A new version the change check saw is now read.
    await db
      .from("documents")
      .update({ clarity_measures: measures, ...(typeof page.text === "string" ? { text_hash: textHash(page.text) } : {}) })
      .eq("id", documentId);
    // Where the document applies and who provides the service, found from the same text. A failure here is no failed reading.
    await findFacts(documentId, url, page.text, { answer: facts ?? undefined }).catch((e) => console.error("facts failed", url, e));
    // An independent copy of a page we fetched just now (never pasted text, nor a text we already held), only for a
    // reading bound to be public (the PO, 29 Dec 2026, cleared with conditions). After the reply: it never holds up or
    // fails the reading.
    if (!pasted || opts.fetched) {
      const archive = { at: page.url || url, hash: textHash(page.text), publicBound: !awaiting && industry !== "Held" };
      await inBackground(() => keepArchiveCopy(db, documentId, archive.at, archive.hash, { publicBound: archive.publicBound }));
    }
    // A new or changed reading may be a new or changed public page: search engines hear of it (IndexNow).
    await pingSearch();
  } catch (e) {
    // A home page: its terms and privacy policy are read instead, for the reading already used.
    if (e instanceof HomePage && !opts.again && !opts.followed) {
      const read = (id: string, link: string) => runReading(id, link, undefined, { named: opts.named, awaiting: opts.awaiting, followed: true });
      if (await followLinks(db, documentId, e.found, read).catch(() => false)) return;
    }
    console.error("reading failed", url, e);
    if (opts.again) throw e;
    // The spending limit is reached: the reading waits, with its pasted text, instead of failing (the PO, 26 Dec 2026).
    if (spendLimitReached(e) && (await addToWaiting(db, documentId, pasted ?? null, opts))) return;
    const message = e instanceof Refused ? e.message : "The reading did not finish. Try again later.";
    await db.from("documents").update({ status: "failed", error: message, ...(e instanceof SiteRefused ? { site_refused: true } : {}) }).eq("id", documentId);
  } finally {
    // The admin page's "Reading now" ends here, whether the reading worked or not.
    await db.from("documents").update({ reading_started_at: null }).eq("id", documentId);
  }
}
