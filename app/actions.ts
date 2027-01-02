"use server";

import { safeNext } from "@/lib/signup";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { loadMixed } from "@/lib/companies";
import { isoDate } from "@/lib/dates";
import { checkedUrl, countWords, plainUrl, Refused } from "@/lib/fetch-doc";
import { ADMIN_INDUSTRIES, isSignedInOnly, leavesSignedIn, seesAdult } from "@/lib/industries";
import { FREE_READINGS, MAX_PASTE, PASTE_TRIES, SITE_DAILY } from "@/lib/questions";
import { readingsLimit } from "@/lib/allowance";
import { memberKey } from "@/lib/member-key";
import { busyNow } from "@/lib/busy";
import { leftOut } from "@/lib/left-out";
import { MODEL, PROMPT_VERSION } from "@/lib/versions";
import { replacementOf } from "@/lib/replacement-of";
import { circles } from "@/lib/replaces";
import { runReading } from "@/lib/run-reading";
import { readWaiting } from "@/lib/read-waiting";
import { waitingCount, WAITING_AT_ONCE } from "@/lib/wait-list";
import { findFacts } from "@/lib/find-facts";
import { kindFor, same } from "@/lib/region";
import { searchQuery } from "@/lib/search-query";
import { cleanAddress, findByAddress } from "@/lib/repeats";
import { isPasteHow } from "@/lib/copy";
import { CATCH_UP_AT_ONCE, catchUpList } from "@/lib/catch-up";
import { readDocument } from "@/lib/reading";
import { drawRow, keepDraw, tokens } from "@/lib/draws";
import { NEXT_VERSION } from "@/lib/reading-next";
import { loadHeld, payload } from "@/lib/settle-held";
import { readerOf } from "@/lib/readers";
import { TRIAL_AT_ONCE } from "@/lib/trial";
import { BUNDLE_AT_ONCE, BUNDLE_VERSION, bundleOf, isCut, readBundle, withSources } from "@/lib/bundle";
import { leansOn, type WithPoints } from "@/lib/inherit";
import { LINK_FIELDS } from "@/lib/sub-shown";
import { readingsOn } from "@/lib/readings-switch";
import { getViewer, serverClient } from "@/lib/supabase/server";
import { slugFor } from "@/lib/slug";
import { checkPaste } from "@/lib/paste-check";
import { noticeIfLive } from "@/lib/live-email";
import { pingSearch } from "@/lib/indexnow";
import { accountByEmail, noticeMoreReadings } from "@/lib/more-readings-email";
import { reservesText } from "@/lib/not-read";

// Every admin action can change how many documents need an admin, which the masthead counts beside Admin. The masthead
// lives in the root layout, which a redirect alone keeps as it was, so the count went stale until a full reload (the
// review, 30 Dec 2026). Nothing here is cached on the server, so this only redraws the page and its layout.
const freshMasthead = () => revalidatePath("/", "layout");

// The one search box: a name searches, an address starts a reading.
export async function search(form: FormData) {
  const asked = searchQuery(String(form.get("q") ?? ""));
  if (!("link" in asked)) redirect(asked.words ? `/?q=${encodeURIComponent(asked.words)}` : "/");
  const q = asked.link;

  // The address is only parsed here. Its name is looked up (DNS) only for a signed-in person about to add it, so a
  // visitor cannot make the server look up names (the security audit).
  let url: URL;
  try {
    url = new URL(cleanAddress(plainUrl(q).toString()));
  } catch {
    redirect("/?problem=address");
  }
  const db = serverClient();
  // The same page at a slightly different address is the document we hold (the repeat check).
  const existing = await findByAddress(db, url.toString());
  // A link to the plain page opens the version in force.
  // Straight to the page, with no line about cost: it added height and said little (the PO, 28 Dec 2026).
  if (existing) redirect(`/d/${((await replacementOf(db, existing.id)) ?? existing).slug}`);
  if (leftOut(url.toString())) redirect("/?problem=address");
  // Nothing is written while readings are off, and nobody is sent to sign in.
  if (!readingsOn()) redirect("/?problem=off");

  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?problem=needed");
  try {
    await checkedUrl(url.toString());
  } catch {
    redirect("/?problem=address");
  }
  const slug = slugFor(url);
  // A member's links are counted by their email's key. Without the key's secret, nothing is counted loosely: the link
  // is refused (the PO, 27 Dec 2026).
  const key = viewer.isAdmin ? null : memberKey(viewer.email);
  if (!viewer.isAdmin && !key) {
    console.error("addDocument: MEMBER_KEY_SECRET is not set");
    redirect("/?problem=save");
  }
  // The database counts and adds in one step, so many requests at once cannot pass the limit.
  const { data: id, error } = await db.rpc("add_document", {
    p_slug: slug,
    p_url: url.toString(),
    p_company: url.hostname.replace(/^www\./, ""),
    p_viewer: viewer.id,
    p_limit: await readingsLimit(db, viewer),
    p_site_limit: SITE_DAILY,
    p_key: key,
  });
  if (error) redirect(error.message.includes("too many links") ? "/?problem=busy" : error.message.includes("site full") ? "/?problem=full" : "/?problem=save");
  if (!id) redirect("/?problem=limit");
  after(() => runReading(id, url.toString(), undefined, { named: !viewer.isAdmin }));
  redirect(`/d/${slug}`);
}

// Admin: read many links, three at a time.
export async function readMany(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin?problem=off");
  const db = serverClient();
  const lines = String(form.get("links") ?? "").split(/\s+/).filter(Boolean).slice(0, 12);
  const jobs: { id: string; url: string }[] = [];
  for (const line of lines) {
    try {
      const url = new URL(cleanAddress((await checkedUrl(line)).toString()));
      if (leftOut(url.toString())) continue;
      // A page we hold already, at this or a slightly different address, is not read again.
      if (await findByAddress(db, url.toString())) continue;
      const { data: row } = await db
        .from("documents")
        .upsert({ slug: slugFor(url), url: url.toString(), company: url.hostname.replace(/^www\./, ""), created_by: viewer.id, status: "queued" }, { onConflict: "url", ignoreDuplicates: true })
        .select("id")
        .maybeSingle();
      if (row) jobs.push({ id: row.id, url: url.toString() });
    } catch {}
  }
  after(async () => {
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map((j) => runReading(j.id, j.url)));
  });
  redirect("/admin?queued=" + jobs.length);
}

// Admin: for sites that block robots, paste the text by hand.
export async function readPasted(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  // The paste box on a failed reading's page sends its own address, so a problem is shown there (23 Dec 2026).
  const back = safeNext(String(form.get("back") ?? ""));
  function fail(code: string): never {
    redirect(back?.startsWith("/d/") ? `${back}?problem=${code}#paste` : `/admin?problem=${code}`);
  }
  if (!readingsOn()) fail("off");
  const text = String(form.get("text") ?? "").trim();
  let url: URL;
  try {
    url = new URL(cleanAddress((await checkedUrl(String(form.get("url") ?? ""))).toString()));
  } catch {
    fail("address");
  }
  if (leftOut(url.toString())) fail("left-out");
  if (countWords(text) < 200) fail("short");
  // How the text was got is kept as the record of the method (the PO, 21 Dec 2026).
  const how = form.get("how");
  if (!isPasteHow(how)) fail("how");
  const db = serverClient();
  // A failed or earlier reading at this address is read again from the pasted text.
  const held = await findByAddress(db, url.toString());
  const { data: old } = held ? await db.from("documents").select("id, slug").eq("id", held.id).maybeSingle() : { data: null };
  // A page whose site refused our reader may be copied by hand: the block is on our reader, not on people (the PO,
  // 22 Dec 2026). Our reader still obeys it.
  if (old && (await replacementOf(db, old.id))) fail("replaced");
  let row: { id: string; slug: string } | null = old;
  if (!row) {
    const made = await db
      .from("documents")
      .insert({ slug: slugFor(url), url: url.toString(), company: url.hostname.replace(/^www\./, ""), created_by: viewer.id })
      .select("id, slug")
      .single();
    row = made.data;
  }
  if (!row) fail("save");
  const { id, slug } = row;
  // Marked as being read before the page opens, so a failed reading's old note never shows over the new one. Checked:
  // on 26 Dec 2026 a paste was read while its page still showed the old failure, so the person thought nothing
  // happened. If the mark does not hold, say so and read nothing.
  const { data: marked, error: markError } = await db
    .from("documents")
    .update({ status: "reading", error: null, paste_how: how })
    .eq("id", id)
    .select("status")
    .maybeSingle();
  if (markError || marked?.status !== "reading") {
    console.error("paste not marked as reading", id, markError);
    fail("save");
  }
  after(() => runReading(id, url.toString(), text));
  redirect(`/d/${slug}`);
}

const MIN_WORDS = 200;

// A tester: paste the text of a link they added, when the page itself could not be read. This covers sites that
// refuse our reader (the PO, 17 Dec): a person opens the page and copies it. Our reader
// still obeys the refusal. Only the tester and admins see the reading until an admin publishes it.
export async function pasteOwn(form: FormData) {
  const viewer = await getViewer();
  if (!viewer) redirect("/sign-in?problem=needed");
  if (!readingsOn()) redirect("/?problem=off");
  const db = serverClient();
  const { data: doc } = await db
    .from("documents")
    .select("id, slug, url, industry, created_by, site_refused, error, refusal_reason")
    .eq("id", String(form.get("id") ?? ""))
    .maybeSingle();
  // An admin pastes in /admin instead. A page whose site blocks our reader may be pasted by anyone signed in (the PO,
  // 22 Dec 2026). It stays with the person who added it; the reading counts against the person who pasted (27 Dec).
  if (!doc || viewer.isAdmin || (doc.created_by !== viewer.id && !doc.site_refused)) redirect("/");
  // A Gambling or Adult page is pasted only by someone who ticked 18 or over, as only they may see it (the security audit).
  if (isSignedInOnly(doc.industry) && !seesAdult(viewer)) redirect(`/d/${doc.slug}`);
  // A site that reserves its text from machine reading is never pasted (the PO, 23 Dec 2026).
  if (leftOut(doc.url) || reservesText(doc)) redirect(`/d/${doc.slug}?problem=closed`);
  const text = String(form.get("text") ?? "").trim();
  if (countWords(text) < MIN_WORDS) redirect(`/d/${doc.slug}?problem=short`);
  if (text.length > MAX_PASTE) redirect(`/d/${doc.slug}?problem=long`);
  const key = memberKey(viewer.email);
  if (!key) {
    console.error("pasteOwn: MEMBER_KEY_SECRET is not set");
    redirect(`/d/${doc.slug}?problem=closed`);
  }
  // The database checks and claims in one step, so two clicks start one reading. Hidden before the reading starts.
  const { data: claim, error } = await db.rpc("start_paste", {
    p_document_id: doc.id,
    p_viewer: viewer.id,
    p_limit: (await readingsLimit(db, viewer)) ?? 0,
    p_tries: PASTE_TRIES,
    p_key: key,
  });
  if (error || claim !== "ok") redirect(`/d/${doc.slug}?problem=${claim === "limit" ? "limit" : "closed"}`);
  after(() => runReading(doc.id, doc.url, text, { awaiting: true }));
  redirect(`/d/${doc.slug}`);
}

// Admin: publish a reading made from a tester's pasted text. Only the reading the admin was looking at: a newer one
// waits for its own look.
export async function publishDoc(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const db = serverClient();
  // A pasted reading of a page whose site refused our reader is published like any other (the PO, 22 Dec 2026).
  const { data, error } = await db
    .from("documents")
    .update({ awaiting_check: false })
    .eq("id", String(form.get("id")))
    .eq("status", "done")
    .eq("read_at", String(form.get("read_at")))
    .select("id");
  if (!error && data?.length) after(() => noticeIfLive(db, String(form.get("id"))));
  if (!error && data?.length) await pingSearch();
  redirect(error ? "/admin?problem=save" : data?.length ? "/admin" : "/admin?problem=changed");
}

// Admin: check a pasted reading against the page, copied again by the admin, and publish it at once if they agree
// (the PO, 22 Dec 2026). Nothing is read again and no AI is used. See lib/paste-check.ts.
export async function comparePasted(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const id = String(form.get("id"));
  const readAt = String(form.get("read_at"));
  const again = String(form.get("text") ?? "");
  const back = (query: string) => `/admin?${query}&pid=${encodeURIComponent(id)}#doc-${id}`;
  if (countWords(again) < MIN_WORDS) redirect(back("problem=short"));
  const db = serverClient();
  const { data: doc } = await db
    .from("documents")
    .select("id, status, awaiting_check, paste_count, read_at, parent_quote, region_quote, kind_quote, points(quotes)")
    .eq("id", id)
    .maybeSingle();
  if (!doc || doc.status !== "done" || !doc.awaiting_check || doc.paste_count === 0) redirect(back("problem=changed"));
  if (doc.read_at !== readAt) redirect(back("problem=changed"));
  const { data: held } = await db.from("document_texts").select("body").eq("document_id", id).maybeSingle();
  if (!held?.body) redirect(back("problem=save"));
  const quotes = [
    ...((doc.points ?? []) as { quotes: { text: string }[] }[]).flatMap((p) => (p.quotes ?? []).map((q) => q.text)),
    ...[doc.parent_quote, doc.region_quote, doc.kind_quote].filter((q): q is string => !!q),
  ];
  const c = checkPaste(String(held.body), again, quotes);
  const counts = `f=${c.found}&n=${c.sentences}&qf=${c.quotesFound}&qn=${c.quotes}`;
  if (!c.pass) redirect(back(`compared=0&${counts}`));
  const { data, error } = await db
    .from("documents")
    .update({ awaiting_check: false })
    .eq("id", id)
    .eq("status", "done")
    .eq("read_at", readAt)
    .select("id");
  if (!error && data?.length) after(() => noticeIfLive(db, id));
  if (!error && data?.length) await pingSearch();
  redirect(error ? back("problem=save") : data?.length ? `/admin?compared=1&${counts}` : back("problem=changed"));
}

// Admin: open the page again and read what it says now. The old reading stays on show meanwhile, and is kept as an
// earlier version if the text changed. A failure leaves it as it was, with the reason beside it in /admin.
export async function readAgain(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin?problem=off");
  const db = serverClient();
  const { data: doc } = await db.from("documents").select("id, url, status, paste_count, reading_started_at").eq("id", String(form.get("id"))).maybeSingle();
  // Never while another reading of it is running, a first one or a reading again.
  if (!doc || !["done", "failed"].includes(doc.status) || busyNow(doc)) redirect("/admin?problem=busy");
  if (leftOut(doc.url)) redirect("/admin?problem=left-out");
  // Its page now holds the newer version's text. Reading it here would write over the old version.
  if (await replacementOf(db, doc.id)) redirect("/admin?problem=replaced");
  const again = doc.status === "done";
  // Pasted text is read again from the text we hold: its page refused us, or the person chose to paste it.
  const { data: held } = doc.paste_count > 0 ? await db.from("document_texts").select("body").eq("document_id", doc.id).maybeSingle() : { data: null };
  const text = (held?.body as string | undefined) || undefined;
  await db.from("documents").update({ reading_started_at: new Date().toISOString() }).eq("id", doc.id);
  after(async () => {
    try {
      await runReading(doc.id, doc.url, text, { again });
    } catch (e) {
      await db.from("documents").update({ error: `Read again failed. ${e instanceof Refused ? e.message : "Try again later."}` }).eq("id", doc.id);
    }
  });
  redirect("/admin?queued=1");
}

// Admin: bring documents up to date from the text we hold, six a click, three at once, so a click stays within the
// time a request may run. A document read under older instructions is read again, which also finds its region and
// parent; one that needs only those gets the small call. A document with no text held is left for "Read again". A
// failed reading leaves the old one on show, with the reason beside it.
export async function catchUp() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin?problem=off");
  const db = serverClient();
  const { data: docs } = await db
    .from("documents")
    .select("id, url, status, prompt_version, awaiting_check, region_checked_at, region_by, parent_checked_at, parent_by, kind_checked_at, kind_by, reading_started_at");
  const list = catchUpList(docs ?? [], PROMPT_VERSION);
  const { data: held } = list.length ? await db.from("document_texts").select("document_id").in("document_id", list.map((j) => j.doc.id)) : { data: [] };
  const withText = new Set((held ?? []).map((t) => t.document_id));
  const jobs = list.filter((j) => withText.has(j.doc.id)).slice(0, CATCH_UP_AT_ONCE);
  if (!jobs.length) redirect("/admin?queued=0");
  const { data: texts } = await db.from("document_texts").select("document_id, body").in("document_id", jobs.map((j) => j.doc.id));
  const body = new Map((texts ?? []).map((t) => [t.document_id, t.body as string]));
  const ready = jobs.filter((j) => body.has(j.doc.id));
  await db.from("documents").update({ reading_started_at: new Date().toISOString() }).in("id", ready.map((j) => j.doc.id));
  after(async () => {
    const one = ({ doc, kind }: (typeof ready)[number]) =>
      kind === "read"
        ? runReading(doc.id, doc.url, body.get(doc.id), { again: true }).catch(async (e) => {
            await db.from("documents").update({ error: `Read again failed. ${e instanceof Refused ? e.message : "Try again later."}` }).eq("id", doc.id);
          })
        : findFacts(doc.id, doc.url, body.get(doc.id)!, { missingOnly: true })
            .catch((e) => console.error("facts failed", doc.url, e))
            .finally(() => db.from("documents").update({ reading_started_at: null }).eq("id", doc.id));
    for (let i = 0; i < ready.length; i += 3) await Promise.all(ready.slice(i, i + 3).map(one));
  });
  redirect(`/admin?queued=${jobs.length}`);
}

// Admin: read the readings that wait for the AI's spending limit (the PO, 26 Dec 2026). The oldest first, up to six;
// if the limit is still reached, they go back on the list without more calls.
export async function readWaitingNow() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin?problem=off");
  const db = serverClient();
  const n = Math.min(WAITING_AT_ONCE, await waitingCount(db));
  if (!n) redirect("/admin");
  after(() => readWaiting().then((r) => console.log("waiting read", r)).catch((e) => console.error("waiting failed", e)));
  redirect(`/admin?queued=${n}`);
}

// Admin: one person's free readings, by their email. Testers get more than everyone's three; 0 stops new readings.
export async function setAllowance(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const email = String(form.get("email") ?? "").trim();
  const readings = Number(form.get("readings"));
  if (!email || !Number.isInteger(readings) || readings < 0 || readings > 1000) redirect("/admin?problem=allowance#allowances");
  const db = serverClient();
  // What they had before, so the email goes only when their readings went up (signed by the PO, 27 Dec 2026).
  const account = await accountByEmail(db, email);
  const had = account ? (await db.from("allowances").select("free_readings").eq("user_id", account.id).maybeSingle()).data : null;
  const before = typeof had?.free_readings === "number" ? had.free_readings : FREE_READINGS;
  const { data, error } = await db.rpc("set_allowance", { p_email: email, p_readings: readings });
  if (!error && data && account) await noticeMoreReadings(db, account, before, readings);
  redirect(error ? "/admin?problem=allowance-save#allowances" : data ? "/admin?saved=allowance#allowances" : "/admin?problem=no-account#allowances");
}

// Admin: the parent company, the date a document takes effect, or the older version it replaces. Each has its own form, and only the one sent is
// changed, so an old page never writes over a newer value. Either may be left empty.
export async function setFacts(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const change: {
    company?: string;
    parent?: string | null;
    applies_to?: string | null;
    region_by?: string;
    region_flag?: null;
    region_quote?: string | null;
    region_suggested?: null;
    parent_by?: string;
    parent_flag?: null;
    parent_quote?: string | null;
    parent_kind?: string | null;
    parent_suggested?: null;
    effective_on?: string | null;
    replaces?: string | null;
  } = {};
  const db = serverClient();
  // What the AI suggested for a held region or parent. Accepted as it is, it keeps its quote, so the page says what the
  // quote says ("Provided by"). Changed or typed, it is a person's own, with no quote. "Reject" saves none.
  const held =
    form.has("parent") || form.has("applies_to")
      ? (await db.from("documents").select("region_suggested, region_quote, parent, parent_by, parent_suggested, parent_quote, parent_kind").eq("id", String(form.get("id"))).maybeSingle()).data
      : null;
  const rejected = form.get("reject") === "1";
  if (form.has("effective_on")) {
    const date = String(form.get("effective_on")).trim();
    if (date && !isoDate(date)) redirect("/admin?problem=date");
    change.effective_on = date || null;
  }
  // A person's parent always stands: the AI never replaces it.
  if (form.has("parent")) {
    change.parent = rejected ? null : String(form.get("parent")).trim().slice(0, 80) || null;
    // Confirming the reader's own parent, unchanged, keeps its quote too (the company board, 1 Jan 2027): a person
    // checks each against its quote, and the page still says what the quote says.
    const confirmed = !!change.parent && held?.parent_by === "reader" && !!held.parent && same(change.parent, held.parent);
    const accepted = (!!change.parent && !!held?.parent_suggested && same(change.parent, held.parent_suggested)) || confirmed;
    Object.assign(change, {
      parent_by: "person",
      parent_flag: null,
      parent_suggested: null,
      parent_quote: accepted ? held!.parent_quote : null,
      parent_kind: accepted ? kindFor(held!.parent_kind, held!.parent_quote) : null,
    });
  }
  // Where the document applies, when it says it is for one place only. Only a person sets it. Empty means none.
  // A person's region always stands: the AI never replaces it.
  if (form.has("applies_to")) {
    change.applies_to = rejected ? null : String(form.get("applies_to")).replace(/\s+/g, " ").trim().slice(0, 40) || null;
    const accepted = !!change.applies_to && !!held?.region_suggested && same(change.applies_to, held.region_suggested);
    Object.assign(change, { region_by: "person", region_flag: null, region_suggested: null, region_quote: accepted ? held!.region_quote : null });
  }
  // The company's name, which every later reading from its site takes (lib/sites.ts). Never empty.
  if (form.has("company")) {
    const company = String(form.get("company")).trim().slice(0, 60);
    if (!company) redirect("/admin?problem=name");
    change.company = company;
  }
  if (form.has("replaces")) {
    const id = String(form.get("id"));
    const to = String(form.get("replaces"));
    if (to) {
      // Two versions of one kind of document, and never in a circle.
      const { data: all } = await db.from("documents").select("id, doc_type, replaces");
      const [doc, old] = [id, to].map((x) => all?.find((d) => d.id === x));
      if (!all || !doc || !old || doc.doc_type !== old.doc_type || circles(id, to, all)) redirect("/admin?problem=replaces");
    }
    change.replaces = to || null;
  }
  if (!Object.keys(change).length) redirect("/admin");
  const { error } = await db.from("documents").update(change).eq("id", String(form.get("id")));
  if (!error) await pingSearch();
  redirect(error ? "/admin?problem=save" : "/admin");
}

// Admin: remove a reading.
export async function removeDoc(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  await serverClient().from("documents").delete().eq("id", String(form.get("id")));
  await pingSearch();
  redirect("/admin");
}

// Admin: set a document's industry by hand. Only a person sets Government, or moves a document out of Held.
export async function setIndustry(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const industry = String(form.get("industry") ?? "");
  const id = String(form.get("id"));
  // A problem shows on the document's own row, opened, so the person sees it where they pressed Save (31 Dec 2026).
  const problemAt = (what: string) => `/admin?problem=${what}&pid=${encodeURIComponent(id)}&in=industry#doc-${id}`;
  if (!(ADMIN_INDUSTRIES as readonly string[]).includes(industry)) redirect(problemAt("industry"));
  const db = serverClient();
  // Moving a document the system held out of Held is a person's choice: no later finding holds it again.
  const { data: doc } = await db.from("documents").select("held_from, industry").eq("id", id).maybeSingle();
  const released = doc?.held_from != null && industry !== "Held" ? { held_from: null, kind_by: "person" } : {};
  // Out of Gambling or Adult only with a one-line reason, and every move records who and when (the PO,
  // 31 Dec 2026). Accepting a reading's suggestion is the same move.
  const reason = String(form.get("reason") ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
  if (leavesSignedIn(doc?.industry, industry) && !reason) redirect(problemAt("reason"));
  const record = { industry_set_by: viewer.id, industry_set_at: new Date().toISOString(), industry_reason: reason || null, industry_suggested: null };
  // A person's choice sticks: no later reading or change check moves it (28 Dec 2026).
  const { error } = await db.from("documents").update({ industry, industry_by: "person", ...record, ...released }).eq("id", id);
  if (error) redirect(problemAt("save"));
  after(() => noticeIfLive(db, id));
  await pingSearch();
  // From a document's own page, back to that page (26 Dec 2026).
  const page = safeNext(String(form.get("back") ?? ""));
  redirect(page?.startsWith("/d/") ? page : "/admin");
}

// Admin: a person's check of one reading. Only a person who compared every finding, and each point not found, with
// the document presses it, from their own admin account, so the line they attest to must be ticked. It records who
// and which reading. A check by someone who checked outside admin keeps their name. It clears itself when the reading
// or its findings change (the database does this). A check never changes a mark, a place or the order.
export async function markChecked(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (form.get("attest") !== "yes") redirect("/admin?problem=attest");
  const db = serverClient();
  const id = String(form.get("id"));
  const { data: doc } = await db.from("documents").select("status, read_at, prompt_version").eq("id", id).maybeSingle();
  if (!doc || doc.status !== "done" || !doc.read_at) redirect("/admin?problem=save");
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const { error } = await db
    .from("documents")
    .update({ checked_at: new Date().toISOString(), checked_by: viewer.id, checked_by_name: name || null, checked_read_at: doc.read_at, checked_prompt: doc.prompt_version })
    .eq("id", id)
    .eq("read_at", doc.read_at);
  if (error) redirect("/admin?problem=save");
  redirect("/admin");
}

// Admin: take a check back.
export async function removeCheck(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const { error } = await serverClient()
    .from("documents")
    .update({ checked_at: null, checked_by: null, checked_by_name: null, checked_read_at: null, checked_prompt: null })
    .eq("id", String(form.get("id")));
  if (error) redirect("/admin?problem=save");
  redirect("/admin");
}

// Admin: show a document the system held as not a main terms or policy. It goes back to the industry it had, and a
// person's choice stands: no later finding or reading holds it again.
export async function showAnyway(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const db = serverClient();
  const id = String(form.get("id"));
  const { data: doc } = await db.from("documents").select("industry, held_from").eq("id", id).maybeSingle();
  if (!doc) redirect("/admin?problem=save");
  const back = doc.industry === "Held" && doc.held_from ? { industry: doc.held_from } : {};
  const { error } = await db.from("documents").update({ ...back, held_from: null, kind_by: "person" }).eq("id", id);
  if (error) redirect("/admin?problem=save");
  after(() => noticeIfLive(db, id));
  await pingSearch();
  // From a document's own page, back to that page (26 Dec 2026).
  const page = safeNext(String(form.get("back") ?? ""));
  redirect(page?.startsWith("/d/") ? page : "/admin");
}

// Admin: read chosen documents with the candidate instructions, from the text we hold, and keep the answers beside the
// live readings for comparison. Nothing the public sees changes.
export async function runTrial(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin/trial?problem=off");
  const ids = form.getAll("id").map(String).slice(0, TRIAL_AT_ONCE);
  if (!ids.length) redirect("/admin/trial?problem=none");
  // Only a reader on the list: nothing else is sent anywhere.
  const reader = readerOf(String(form.get("model") ?? ""));
  if (!reader) redirect("/admin/trial?problem=reader");
  const db = serverClient();
  const { data: docs } = await db.from("documents").select("id, url").in("id", ids).eq("status", "done");
  const { data: texts } = await db.from("document_texts").select("document_id, body").in("document_id", ids);
  const body = new Map((texts ?? []).map((t) => [t.document_id, t.body as string]));
  const jobs = (docs ?? []).filter((d) => body.has(d.id) && !leftOut(d.url));
  if (!jobs.length) redirect("/admin/trial?problem=none");
  after(async () => {
    const one = async (d: { id: string; url: string }) => {
      try {
        const r = await readDocument(body.get(d.id)!, d.url, "next", reader.model);
        // What it says of the document itself is kept too, to compare with the live reading (31 Dec 2026).
        await db.from("reader_trials").insert({
          document_id: d.id,
          version: NEXT_VERSION,
          model: reader.model,
          points: r.points,
          industry: r.industry,
          service_kind: r.service_kind,
          public_body: r.public_body,
          ...tokens(r.usage),
        });
        // Kept with every other reading. What the quote check left out stays in that table, and the trial page never shows it.
        await keepDraw(db, drawRow(d.id, r, { role: "trial", model: reader.model, promptVersion: NEXT_VERSION, text: body.get(d.id) }));
      } catch (e) {
        await db
          .from("reader_trials")
          .insert({ document_id: d.id, version: NEXT_VERSION, model: reader.model, error: e instanceof Refused ? e.message : "The trial reading failed." });
      }
    };
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one));
  });
  redirect(`/admin/trial?started=${jobs.length}&reader=${encodeURIComponent(reader.model)}`);
}

// Admin: read chosen add-ons in one call each with the documents they name, and keep the answers beside the rule's
// preview (the PO, 27 Dec 2026). A trial only: nothing the public sees changes, and nothing is ranked.
export async function runBundleTrial(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  if (!readingsOn()) redirect("/admin/bundle?problem=off");
  const ids = form.getAll("id").map(String).slice(0, BUNDLE_AT_ONCE);
  if (!ids.length) redirect("/admin/bundle?problem=none");
  const db = serverClient();
  const { data: rows } = await db.from("documents").select(`${LINK_FIELDS}, url`).eq("status", "done");
  const docs = (rows ?? []) as unknown as (WithPoints & { id: string; url: string; title: string | null; company: string; doc_type: string; kind: string | null; kind_by: string | null })[];
  const bundles = ids
    .map((id) => docs.find((d) => d.id === id && d.kind === "add_on"))
    .flatMap((a) => (a ? [bundleOf(a, docs, (x, all) => leansOn(x, all) as typeof all)] : []))
    .filter((b) => b.length > 1 && b.every((d) => !leftOut(d.url)));
  if (!bundles.length) redirect("/admin/bundle?problem=none");
  const need = [...new Set(bundles.flat().map((d) => d.id))];
  const { data: texts } = await db.from("document_texts").select("document_id, body").in("document_id", need);
  const body = new Map((texts ?? []).map((t) => [t.document_id, t.body as string]));
  const held = bundles.filter((b) => b.every((d) => body.has(d.id)));
  // A bundle with a document too long to read whole is not read, so no cut bundle is ever scored.
  const jobs = held.filter((b) => !isCut(b.map((d) => ({ text: body.get(d.id)! }))));
  if (!jobs.length) redirect(`/admin/bundle?problem=${held.length ? "long" : "none"}`);
  after(async () => {
    const one = async (b: (typeof jobs)[number]) => {
      const addOn = b[0];
      const given = b.map((d) => ({ id: d.id, title: d.title ?? d.company, url: d.url, text: body.get(d.id)! }));
      try {
        const r = await readBundle(given);
        const points = withSources(r.points, given.map((d) => d.id));
        await db.from("reader_trials").insert({ document_id: addOn.id, version: BUNDLE_VERSION, model: MODEL, points, ...tokens(r.usage) });
        // Kept with every other reading, as every reading is.
        await keepDraw(db, drawRow(addOn.id, { ...r, points } as never, { role: "trial", model: MODEL, promptVersion: BUNDLE_VERSION, text: given.map((d) => d.text).join("\n\n") }));
      } catch {
        await db.from("reader_trials").insert({ document_id: addOn.id, version: BUNDLE_VERSION, model: MODEL, error: "The bundle reading failed." });
      }
    };
    for (let i = 0; i < jobs.length; i += 3) await Promise.all(jobs.slice(i, i + 3).map(one));
  });
  // Which add-ons are being read, and since when, so their rows say "Reading now…" until their results land.
  const reading = `&ids=${jobs.map((b) => b[0].id).join(",")}&at=${Date.now()}`;
  redirect(`/admin/bundle?started=${jobs.length}${reading}${held.length > jobs.length ? `&long=${held.length - jobs.length}` : ""}`);
}

// Admin: settle the documents read before reading twice, all at once, from the readings already held (the PO, 25 Dec
// 2026). The plan is worked out again here, and nothing is written unless it matches the audit exactly. The database
// writes every document or none, and only once.
export async function settleHeld() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const db = serverClient();
  const { plan, settled, ready } = await loadHeld(db, PROMPT_VERSION);
  if (!ready) redirect("/admin/settle?problem=failed");
  if (settled) redirect("/admin/settle?problem=already");
  if (!plan.ok) redirect("/admin/settle?problem=plan");
  const { error } = await db.rpc("settle_held", { p_docs: payload(plan) });
  if (error) {
    console.error("settling failed", error.message);
    redirect("/admin/settle?problem=failed");
  }
  redirect("/admin/settle?done=1");
}

// A person has looked at a company with Gambling or Adult documents beside ordinary ones, and found its ordinary ones
// are not gambling or adult (the company board, 1 Jan 2027). The look covers the ordinary documents it saw, worked out
// again here, not taken from the form.
// Admin: a page showed an earlier version again, and a person keeps the live reading (1 Jan 2027). The date and version
// stay as the record; only the count of checks in a row goes back to none.
export async function keepLiveReading(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const { error } = await serverClient().from("documents").update({ swap_back_times: 0 }).eq("id", String(form.get("id")));
  if (error) redirect("/admin?problem=save#swap-back");
  redirect("/admin#swap-back");
}

export async function lookedAtCompany(form: FormData) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  freshMasthead();
  const key = String(form.get("company") ?? "");
  const db = serverClient();
  const company = (await loadMixed(db)).find((m) => m.key === key);
  if (!company) redirect("/admin#companies");
  const { error } = await db
    .from("board_checks")
    .upsert({ company: key, docs: company.ordinary.map((d) => d.id).sort(), checked_by: viewer.id, checked_at: new Date().toISOString() });
  if (error) redirect("/admin?problem=save#companies");
  redirect("/admin#companies");
}
