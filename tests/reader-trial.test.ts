import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEXT_VALUE, VALUE } from "@/lib/questions";
import { NEXT_VERSION, SYSTEM_NEXT } from "@/lib/reading-next";
import { SYSTEM } from "@/lib/instructions";
import { PROMPT_VERSION } from "@/lib/versions";
import { byReader, compare, sameQuote, summary, type Trial, type TrialDoc } from "@/lib/trial";
import { costOf, LIVE_READER, READERS, readerOf } from "@/lib/readers";
import { INDUSTRIES, isHidden, isSignedInOnly } from "@/lib/industries";

// Made up documents only.
const doc = (id: string, labels: string): TrialDoc => ({
  id,
  company: `Shop ${id}`,
  title: "Terms",
  doc_type: "terms",
  service_kind: "consumer",
  points: labels.split(" ").map((label, i) => ({ n: i + 1, label: label as never })),
});

describe("the candidate instructions", () => {
  // Pin moved 24 Dec 2026: event-10 is now the live text, and the candidate is the live text again.
  it("are now the live instructions, event-10, at the same marks (the PO, 24 Dec 2026)", () => {
    expect(PROMPT_VERSION).toBe("event-10");
    expect(NEXT_VERSION).toBe(PROMPT_VERSION);
    expect(SYSTEM_NEXT).toBe(SYSTEM);
    expect(VALUE).toEqual({ C: 1, CC: 0.75, N: 0.35, X: 0.25, R: 0, U: 0 });
    expect(NEXT_VALUE).toEqual(VALUE);
  });

  it("judge every document against one fair deal, never a country's law", () => {
    expect(SYSTEM_NEXT).toContain("It is one standard for every reader, wherever they live.");
    expect(SYSTEM_NEXT).toContain("No country's law sets a label.");
    expect(SYSTEM_NEXT).toContain("Agreeing to the terms, or using the service, is not consent.");
    expect(SYSTEM_NEXT).not.toContain("WHERE THE MIDDLE SITS");
    expect(SYSTEM_NEXT).not.toContain("common consumer contract practice");
  });

  it("never let an opt-out lift a label, and count a promise to some people as one with exceptions", () => {
    expect(SYSTEM_NEXT).toContain("An opt-out never makes a label C or CC.");
    expect(SYSTEM_NEXT).toContain("A commitment made only to some people, such as people in certain regions or on certain plans, is CC");
    expect(SYSTEM_NEXT).toContain('are R, not N.');
    expect(SYSTEM_NEXT).not.toContain("an opt-out the person has to find and use");
  });

  it("set question 7 only by a waiver, a carve-out or an injury exclusion, keeping the fixed sentences word for word", () => {
    expect(SYSTEM_NEXT).toContain("with or without an opt-out and whatever carve-outs it has");
    expect(SYSTEM_NEXT).toContain("a cap, an excluded kind of loss, a limit to money paid, a time limit or an indemnity");
    for (const fixed of [
      "Only text that names death or personal injury (or bodily injury) among what it excludes is an exclusion of liability for injury or death; a general exclusion of all damages or all liability is an excluded kind of loss.",
      "A sentence saying the company does not exclude or limit liability for death or personal injury is not an exclusion.",
      'Words such as "to the extent permitted by law" neither create an exclusion nor remove one.',
      "The finding says what the text says, never whether a court would enforce it.",
      "A general clause that the terms bind successors or assigns is not a waiver that reaches others.",
      "reach_beyond_service: true only when a waiver says it covers disputes beyond the services these terms govern.",
      "reach_binds_others: true only when the waiver's own words bind people other than the person who agrees.",
    ])
      expect(SYSTEM_NEXT, fixed).toContain(fixed);
  });

  it("make question 5 R only for changes made without telling people first (the PO, 20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("or by posting new terms or a new date that take effect on posting.");
    expect(SYSTEM_NEXT).toContain("When people are told before a change applies, continued use counting as acceptance does not make it R, and the finding names it.");
    expect(SYSTEM_NEXT).not.toContain("with continued use as acceptance.");
  });

  it("judge question 5 on material changes, with the refinements (20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("R: can make material changes with no notice before they apply, such as changes that apply at once,");
    expect(SYSTEM_NEXT).toContain("A way to leave is free only when the document says leaving costs nothing, or the service is free.");
    expect(SYSTEM_NEXT).toContain("Posting new terms a stated time before they apply counts as notice, is CC at most");
    expect(SYSTEM_NEXT).toContain('On this question, "from time to time", "at any time", or posting minor updates, does not make it R when material changes are notified first.');
    expect(SYSTEM_NEXT).toContain("The company deciding for itself what counts as material does not make it R on its own, and the finding names it.");
  });

  it("make closing without notice or for any reason R, unless only for a serious breach or a legal need (the PO, 20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("R: can close the account for any or no reason; or can close it without notice for anything wider than a serious or material breach of the terms or a legal need, such as risk, harm or protecting the community;");
    expect(SYSTEM_NEXT).not.toContain("R: can close at any time, for any or no reason, without notice");
  });

  it("let changes skip notice only where the law or security requires it (the PO, 20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("An exception that lets material changes apply without notice only where the law requires it, to fix a security problem, or for changes that do not reduce the person's rights, does not make it R: the label stays what the notice earns.");
    expect(SYSTEM_NEXT).toContain("Any wider exception, such as changes the company calls urgent, or for an emergency, harm or risk, makes it R.");
    expect(SYSTEM_NEXT).toContain("Either way, the finding names the exception in the document's own words.");
    expect(SYSTEM_NEXT).toContain("beyond fees for time used, or what the law requires it to hold.");
    expect(SYSTEM_NEXT).toContain("The finding gives the reasons for closing in the document's own words, and says whether the person can get their data out.");
  });

  it("treat a transfer of the whole business the same way on questions 3 and 6, and only that (20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("A transfer of all or part of the business to a buyer who takes it over, such as in a merger or sale, is not a sale of data, and the finding names it. Data sold on its own, apart from the business, is a sale.");
    expect(SYSTEM_NEXT).not.toContain("assign any of its rights on their own");
  });

  it("weigh assignment on question 6 by who can receive the licence (the PO, 21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("The same holds for a clause letting the company assign its rights to a business that takes over the service, or to affiliates that run the service for it.");
    expect(SYSTEM_NEXT).toContain("A clause letting it assign its rights to its affiliates or group in general makes it CC at most, and the finding names it.");
    expect(SYSTEM_NEXT).toContain("A clause letting it assign its rights to anyone else, or to anyone it chooses, lets the licence go by itself: that is R, and the finding names it.");
  });

  it("say how to tell a business service from a consumer one, and judge both the same way (21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("service_kind: business when the service is sold to businesses or organisations for their work; consumer when it is for people in their own lives.");
    expect(SYSTEM_NEXT).toContain("When one document serves both, record consumer. A business document is judged by the same standard.");
  });

  it("count tracking on question 3, with sale and sharing, and name each use (the PO, 21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("3 Do they sell your data, share it, or track you? Separate four uses:");
    expect(SYSTEM_NEXT).toContain("(d) tracking: watching what the person does, in this service or elsewhere, to build a profile of them or to choose ads.");
    expect(SYSTEM_NEXT).toContain("Running, securing and fixing the service is not tracking, nor are profiles used only to stop fraud or abuse.");
    expect(SYSTEM_NEXT).toContain("Neither is choosing the content the service shows the person, such as a feed, from what they do in it, or ads chosen only from what is on screen at the time.");
    expect(SYSTEM_NEXT).toContain('Choosing ads from what the person does, in this service or elsewhere, such as their "offsite activity", is tracking.');
    expect(SYSTEM_NEXT).toContain("Any text on selling, sharing, profiles or ads makes this point present, so its label is never X.");
    expect(SYSTEM_NEXT).not.toContain("Neither is choosing what the service shows the person");
    expect(SYSTEM_NEXT).toContain("Fair deal: no sale, no sharing for advertising or for others' own purposes, no tracking, only (a).");
    expect(SYSTEM_NEXT).toContain("CC: as the fair deal, but analytics used only in aggregate or de-identified form to improve the service; or sharing for advertising, or tracking, only with the person's opt-in consent.");
    expect(SYSTEM_NEXT).toContain("tracks the person, or lets others track them in the service, such as through advertising tools or social plugins, without opt-in consent; with or without an opt-out.");
    expect(SYSTEM_NEXT).toContain("Using data from other companies' sites and apps, or from the company's other services, to choose ads is tracking, even when no data goes to advertisers.");
    expect(SYSTEM_NEXT).toContain("The finding names each use that applies, and quotes any statement that the company does not sell data or share it with advertisers.");
    expect(SYSTEM_NEXT).not.toContain("or pass it on for others' own use?");
  });

  it("give opt-in one mark on AI training and tracking: one step below never doing it (the PO, 21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("Fair deal: no training of AI or machine-learning models on the person's data or content. CC: trains only with the person's opt-in consent; or does not train by default, with stated exceptions;");
    expect(SYSTEM_NEXT).not.toContain("on the person's data or content unless they opt in");
  });

  it("lift AI training only for a promise on main content, keep a side-matter promise at N, and let R win (the PO, 21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("or promises not to train on the person's main content or data in one of the company's products, such as emails in its mail service or chats in its assistant, and says nothing either way on the rest. The finding names what the promise covers.");
    expect(SYSTEM_NEXT).toContain("or promises no training only for an optional feature or a side matter, such as one writing tool or support messages, and the finding names it.");
    expect(SYSTEM_NEXT).toContain("R: says it may train models on the person's data or content, in any product or feature, with or without an opt-out, even when it promises not to elsewhere.");
  });

  it("keep a named, narrow item kept only to stop abuse inside the CC line on questions 2 and 4, never raising a label (the PO, 21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("CC: periods for some data, vague for the rest; or stated periods, with a named, narrow item kept for good only to stop abuse or enforce the terms, such as the IP address of an account closed for a breach, or a one-way hash used to stop repeat sign-ups.");
    expect(SYSTEM_NEXT).toContain('R: keeps broad kinds of data for good, such as logs, usage data, account data or "certain data"; or keeps data after deletion beyond a stated legal need, other than a narrow item as in CC. The finding names any such item.');
    expect(SYSTEM_NEXT).toContain("CC: deletion for everyone with stated exceptions such as legal holds, or a named, narrow item kept after deletion only to stop abuse or enforce the terms, as in question 2; or deletion for everyone with no stated time; or deletion only for some people.");
    expect(SYSTEM_NEXT).toContain("R: says some data cannot be deleted beyond a stated legal need, other than a narrow item as in CC; deletion is at their discretion; or deletion costs a fee. The finding names any such item.");
    expect(SYSTEM_NEXT).not.toContain("makes it CC at most, and the finding names it. Keeping broad");
    expect(SYSTEM_NEXT).not.toContain("is a stated exception: CC at most");
  });

  it("count binding arbitration as giving up court, but not a required first step (21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain('A clause that makes binding arbitration the route instead of the courts is a waiver of the right to go to court, even without the word "waive".');
    expect(SYSTEM_NEXT).toContain("A required first step, such as mediation or arbitration, with the courts open if it fails, is not, and the finding names the step.");
  });

  it("keep games out of Gambling unless the document lets items be cashed out, or the main play is casino games (21 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("Buying items or currency inside a game is not Gambling.");
    expect(SYSTEM_NEXT).toContain("A paid chance at an item, such as a loot box, is not Gambling either, unless the document lets players exchange or sell the item or currency for money.");
    expect(SYSTEM_NEXT).toContain("A game whose main play is casino games, such as slots, poker or roulette, is Gambling, even with virtual coins that cannot be cashed out.");
  });

  it("offer the six new industries, before Other, and none of them hidden or signed-in only (the PO, 21 Dec 2026)", () => {
    const added = ["Food and drink", "Travel and transport", "Games", "Education", "Health and fitness", "Vehicles"];
    for (const i of added) {
      expect(INDUSTRIES).toContain(i);
      expect(isHidden(i)).toBe(false);
      expect(isSignedInOnly(i)).toBe(false);
    }
    expect(INDUSTRIES.at(-1)).toBe("Other");
  });

  it("never count a general transfer of the whole agreement as passing the licence on (the PO, 20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("A clause letting the company transfer the whole agreement to another business, such as in a merger or sale, does not make the licence sublicensable or transferable: the successor takes the same licence with the same limits, and the finding leaves that clause out.");
  });

  it("ask for no clarity mark, and keep label words out of findings", () => {
    expect(SYSTEM_NEXT).not.toContain("CLARITY");
    expect(SYSTEM_NEXT).toContain("Give any figure, period, fee or place in the document's own words.");
    expect(SYSTEM_NEXT).toContain('A finding never uses the label names or judges the company');
  });
});

describe("the event-10 sentences, now live (the PO, 24 Dec 2026)", () => {
  it("makes the assignment clause that caps question 6 one of the two quotes (24 Dec 2026)", () => {
    expect(SYSTEM).toContain(
      "A clause letting it assign its rights to its affiliates or group in general makes it CC at most, and the finding names it. When a clause on assigning the company's rights sets the cap on this question, one of the two quotes is that clause, and the finding names it.",
    );
  });

  it("makes use of the person's content in the company's own advertising R on question 6, unless they opt in, and leaves names and logos out", () => {
    expect(SYSTEM).toContain(
      "or rights to use content for any purpose. Using the person's content in the company's own advertising, beyond promoting the person's own content, is R, unless the person opts in. A name, trademark or logo is not the person's content on this question.",
    );
    expect(SYSTEM).not.toContain("name or logo");
  });
});

describe("the event-9 sentences, now live (the PO, 24 Dec 2026)", () => {
  it("counts a promise of consent before changes that reduce rights as notice with a period, CC at most", () => {
    expect(SYSTEM).toContain(
      "A promise that changes which reduce the person's rights will not apply without their explicit consent counts, for those changes, as notice with a stated period. On its own it earns CC at most.",
    );
    expect(SYSTEM).toContain("It never lowers what the notice earns, and an R ground elsewhere in this rule still makes it R.");
    expect(SYSTEM).toContain("The finding names the promise in the document's own words, and says so if the company decides which changes reduce rights.");
  });

  it("keeps question 5 on the terms as a whole, and adds no new exception that skips notice", () => {
    expect(SYSTEM).toContain("This question is about changes to the terms as a whole.");
    expect(SYSTEM).toContain(
      "A notice rule for one feature's own terms, fees or availability is not an exception to notice of changes to the terms, unless the document says it is, and the finding names it.",
    );
    expect(SYSTEM).not.toContain("force majeure");
    // The live rule on wider exceptions still stands.
    expect(SYSTEM).toContain("Any wider exception, such as changes the company calls urgent, or for an emergency, harm or risk, makes it R.");
  });

  it("makes deletion left to the company's option or discretion R on question 2, but not a plain may delete (the PO, 24 Dec 2026)", () => {
    expect(SYSTEM).toContain(
      "or keeps data after deletion beyond a stated legal need, other than a narrow item as in CC. The finding names any such item. Words that leave deletion after the person leaves to the company's option or discretion, such as \"at our option\" or \"at our discretion\", are R, as in question 4. A plain \"may delete\" or \"reserves the right to delete\" is not R on its own. The finding quotes the words.",
    );
  });

  it("does not count sharing only to stop fraud, cheating or abuse as sharing for others' own purposes (the PO, 24 Dec 2026)", () => {
    expect(SYSTEM).toContain(
      "nor are profiles used only to stop fraud or abuse. Sharing only to stop fraud, cheating or abuse, such as telling others that an account was banned for it, is not sharing for others' own purposes. The finding names who receives it.",
    );
  });

  it("treats aggregate or anonymised data as not the person's data on question 3, unless it can be identified again", () => {
    expect(SYSTEM).toContain("Data the document says is aggregate, anonymised or de-identified is not the person's data on this question.");
    expect(SYSTEM).toContain("Keeping it, using it or sharing it for other purposes is N, and using it only to improve the service is CC.");
    expect(SYSTEM).toContain("It is R if the document lets that data be identified again, or shares data at the level of the person.");
    expect(SYSTEM).toContain("Data keyed to a person, account, device, hashed email or advertising ID is the person's data, whatever the document calls it.");
    expect(SYSTEM).toContain("Other uses on this question are judged as above, and the lower label wins.");
  });

  it("on closing, counts notice only before the closure, and a no-refund clause as keeping money unless for the person's own serious breach", () => {
    expect(SYSTEM).toContain("On closing, notice means notice before the closure takes effect: a closure that takes effect on the notice itself is without notice.");
    expect(SYSTEM).toContain(
      "Closing because the person becomes insolvent, where the person may also close for the company's insolvency, does not make it R on its own. Closing for any or no reason is R even when both sides may do it.",
    );
    expect(SYSTEM).not.toContain("both sides alike");
    // The live rule on closing for any or no reason still stands.
    expect(SYSTEM).toContain("R: can close the account for any or no reason;");
    expect(SYSTEM).toContain("A no-refund clause that applies when the company closes the account counts as keeping money.");
    expect(SYSTEM).toContain(
      "Keeping the fees for the rest of a fixed term the person chose, when the company closes for the person's own serious or material breach after notice, is not beyond fees for time used. Keeping them for any other closure is.",
    );
  });

  it("opens every finding with what the clause that sets the label says", () => {
    expect(SYSTEM).toContain("The first sentence says what the clause that sets the label says. Anything else comes after it.");
  });
});

describe("the trial comparison", () => {
  it("counts the labels and places that move", () => {
    const docs = [doc("a", "CC CC CC CC CC CC C N"), doc("b", "N N N N N N N N")];
    const trials = [
      { document_id: "a", points: doc("a", "R CC R CC R R R N").points, error: null, created_at: "2026-12-20T10:00:00Z" },
      { document_id: "b", points: doc("b", "N N N N N N N N").points, error: null, created_at: "2026-12-20T10:00:00Z" },
    ];
    const r = compare(docs, trials);
    expect(r.labelsMoved).toBe(5);
    expect(r.labels).toBe(16);
    const a = r.rows.find((x) => x.id === "a")!;
    const b = r.rows.find((x) => x.id === "b")!;
    expect(a.placeNow).toBe(1);
    expect(b.now).toBe(35);
    expect(b.marks).toBe(35);
    expect(b.after).toBe(35);
    expect(a.after).toBeLessThan(b.after);
    expect(a.placeAfter).toBe(2);
    expect(r.placesMoved).toBe(2);
  });

  it("uses the latest trial of each document, and lists one that failed", () => {
    const docs = [doc("a", "N N N N N N N N")];
    const r = compare(docs, [
      { document_id: "a", points: doc("a", "C C C C C C C C").points, error: null, created_at: "2026-12-20T09:00:00Z" },
      { document_id: "a", points: null, error: "The trial reading failed.", created_at: "2026-12-20T10:00:00Z" },
    ]);
    expect(r.rows).toHaveLength(0);
    expect(r.failed).toEqual([{ company: "Shop a", title: "Terms", error: "The trial reading failed." }]);
  });
});

describe("the trial page and its action", () => {
  it("are for admins only, read with the candidate, and keep results away from the public", () => {
    const actions = readFileSync("app/actions.ts", "utf8");
    const run = actions.slice(actions.indexOf("export async function runTrial"));
    expect(run).toContain('if (!viewer?.isAdmin) redirect("/");');
    // Pin moved 24 Dec 2026: the trial now names the AI that reads.
    expect(run).toContain('readDocument(body.get(d.id)!, d.url, "next", reader.model)');
    expect(run).not.toContain("save_reading");
    const page = readFileSync("app/admin/trial/page.tsx", "utf8");
    expect(page).toContain('if (!viewer?.isAdmin) redirect("/");');
    const sql = readFileSync("supabase/migrations/20261220180000_reader_trials.sql", "utf8");
    expect(sql).toContain("revoke all on public.reader_trials from anon, authenticated;");
  });

  it("send the right instructions and schema for each version", () => {
    const reading = readFileSync("lib/reading.ts", "utf8");
    expect(reading).toContain('text: version === "next" ? SYSTEM_NEXT : SYSTEM, cache_control: { type: "ephemeral" }');
    expect(reading).toContain("format: zodOutputFormat(Reading)");
    expect(reading).not.toContain("clarity: z.");
  });
});

describe("the trial page's list", () => {
  it("shows each tried document as one line, with its labels behind it", () => {
    const page = readFileSync("app/admin/trial/page.tsx", "utf8");
    expect(page).toContain('<details key={r.id} className="trial">');
    expect(page).toContain("of 8 moved");
  });

  it("keeps each checkbox beside its document, which shows its path", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain('.wide .trial-pick input[type="checkbox"] { width: auto;');
    expect(css).toContain(".trial-pick label { display: flex;");
    const page = readFileSync("app/admin/trial/page.tsx", "utf8");
    expect(page).toContain("new URL(d.url).pathname");
  });
});

describe("choosing the AI that reads a trial (the PO, 24 Dec 2026)", () => {
  const trial = (id: string, labels: string, more: Partial<Trial> = {}): Trial => ({
    document_id: id,
    points: labels.split(" ").map((label, i) => ({ n: i + 1, label: label as never, finding: `It says ${i + 1}.`, quotes: [{ text: `Clause ${i + 1} of the made up terms.` }] })),
    error: null,
    created_at: "2026-12-24T01:00:00Z",
    ...more,
  });
  const withQuotes = (d: TrialDoc, version = "event-8"): TrialDoc => ({
    ...d,
    prompt_version: version,
    points: d.points.map((p) => ({ ...p, finding: `It says ${p.n}.`, quotes: [{ text: `Clause ${p.n} of the made up terms.` }] })),
  });

  it("offers Opus 5.5, Opus 5.6 and Sonnet 5.5 at list prices, with the live reader first", () => {
    expect(READERS.map((r) => r.model)).toEqual(["claude-opus-5-5", "claude-opus-5-6", "claude-sonnet-5-5"]);
    expect(LIVE_READER).toBe("claude-opus-5-5");
    expect(costOf("claude-opus-5-5", 1_000_000, 100_000)).toBeCloseTo(6);
    expect(costOf("claude-sonnet-5-5", 1_000_000, 100_000)).toBeCloseTo(3);
    expect(costOf("some-other-ai", 10, 10)).toBeNull();
  });

  it("reads only with an AI on the list, and keeps which one read and the tokens it used", () => {
    expect(readerOf("some-other-ai")).toBeNull();
    expect(readerOf(null)?.model).toBe(LIVE_READER);
    const actions = readFileSync("app/actions.ts", "utf8");
    const run = actions.slice(actions.indexOf("export async function runTrial"));
    expect(run).toContain('if (!reader) redirect("/admin/trial?problem=reader");');
    expect(run).toContain("model: reader.model,");
    expect(run).toContain("...tokens(r.usage)");
    expect(run).toContain('role: "trial"');
    const reading = readFileSync("lib/reading.ts", "utf8");
    expect(reading).toContain('version: "current" | "next" = "current", model: string = MODEL, opts');
    expect(reading).toMatch(/messages\.parse\(\{\n\s+model,/);
    const sql = readFileSync("supabase/migrations/20261224100000_reader_trials_model.sql", "utf8");
    expect(sql).toContain("add column if not exists model text;");
    expect(sql).toContain("raise exception 'reader_trials is open to the public';");
  });

  it("counts a trial saved before the choice as the live reader's", () => {
    const trials = [trial("a", "C C C C C C C C"), trial("b", "C C C C C C C C", { model: "claude-sonnet-5-5" })];
    expect(byReader(trials, LIVE_READER).map((t) => t.document_id)).toEqual(["a"]);
    expect(byReader(trials, "claude-sonnet-5-5").map((t) => t.document_id)).toEqual(["b"]);
  });

  it("says which quotes moved, as well as labels, and what a reading cost", () => {
    const docs = [withQuotes(doc("a", "C C C C C C C C"))];
    const t = trial("a", "C C C C C C C R", { model: "claude-sonnet-5-5", input_tokens: 20_000, output_tokens: 4_000 });
    t.points![1] = { ...t.points![1], quotes: [{ text: "A different made up clause." }] };
    const c = compare(docs, [t], "event-8");
    expect(c.labelsMoved).toBe(1);
    expect(c.quotesMoved).toBe(1);
    expect(c.rows[0].points[1]).toMatchObject({ moved: false, quoteMoved: true, quote: "A different made up clause." });
    expect(c.costEach).toBeCloseTo(0.08);
    expect(c.rows[0].fair).toBe(true);
  });

  it("matches a quote that one reading cut shorter than the other", () => {
    expect(sameQuote([{ text: "You may delete your account at any time." }], [{ text: "delete your account at any time" }])).toBe(true);
    expect(sameQuote([{ text: "We keep your data." }], [{ text: "We sell your data." }])).toBe(false);
    expect(sameQuote([], [])).toBe(true);
  });

  it("flags a live reading made with other instructions, so a change may not be the AI's", () => {
    const c = compare([withQuotes(doc("a", "C C C C C C C C"), "event-7")], [trial("a", "C C C C C C C C")], "event-8");
    expect(c.rows[0].fair).toBe(false);
    expect(summary("Claude Sonnet 5.5", "event-8", c)).toContain("Live reading made with event-7 instructions.");
  });

  it("writes the comparison as text: totals, cost, and each point that moved with both findings and quotes", () => {
    const t = trial("a", "C C C C C C C R", { input_tokens: 20_000, output_tokens: 4_000 });
    t.points![7] = { ...t.points![7], finding: "It says they may close it.", quotes: [{ text: "We may close any account." }] };
    const text = summary("Claude Opus 5.5", "event-8", compare([withQuotes(doc("a", "C C C C C C C C"))], [t], "event-8"));
    expect(text).toContain("Reader: Claude Opus 5.5. Instructions: event-8.");
    expect(text).toContain("Labels that move: 1 of 8. Quotes that move: 1 of 8.");
    expect(text).toContain("Cost at list price: US$0.160 a reading, from 1.");
    expect(text).toContain("  8. C to R, quote moved");
    expect(text).toContain("     Tried: It says they may close it.");
    expect(text).toContain('     Quote tried: "We may close any account."');
    expect(text).not.toContain("  1. ");
  });
});

// 31 Dec 2026: before any change to the instructions, a trial must show whether the industry or the consumer or business
// answer would move, as well as the labels. Made up documents only.
describe("what a trial says of the document itself", () => {
  const at = "2026-12-31T00:00:00Z";
  const trial = (id: string, extra: Partial<Trial>): Trial => ({
    document_id: id,
    points: doc(id, "C C C C C C C C").points,
    error: null,
    created_at: at,
    ...extra,
  });
  const live = (id: string, extra: Partial<TrialDoc>): TrialDoc => ({ ...doc(id, "C C C C C C C C"), url: "https://shop.test/terms", industry: "Shopping", industry_by: null, ...extra });

  it("counts an industry or a consumer or business answer that moves", () => {
    const c = compare(
      [live("a", {}), live("b", {}), live("c", { service_kind: "consumer" })],
      [
        trial("a", { industry: "Shopping", service_kind: "consumer", public_body: false }),
        trial("b", { industry: "Gambling", service_kind: "consumer", public_body: false }),
        trial("c", { industry: "Shopping", service_kind: "business", public_body: false }),
      ],
    );
    expect(c.factsKept).toBe(3);
    expect(c.industriesMoved).toBe(1);
    expect(c.kindsMoved).toBe(1);
    expect(c.rows.find((r) => r.id === "b")!.facts.industry).toEqual({ was: "Shopping", will: "Gambling", person: false, moved: true });
    expect(summary("Reader", "event-10", c)).toContain("Industries that move: 1 of 3. Consumer or business that move: 1 of 3.");
    expect(summary("Reader", "event-10", c)).toContain("  Industry: Shopping to Gambling");
    expect(summary("Reader", "event-10", c)).toContain("  Consumer or business: consumer to business");
  });

  it("files a public body's document as a live reading would: Government from a government address, Held otherwise", () => {
    const c = compare(
      [live("g", { url: "https://www.agency.gov.sg/terms", industry: "Government" }), live("h", { industry: "Other" })],
      [trial("g", { industry: "Other", service_kind: "consumer", public_body: true }), trial("h", { industry: "Other", service_kind: "consumer", public_body: true })],
    );
    expect(c.rows.find((r) => r.id === "g")!.facts.industry).toMatchObject({ will: "Government", moved: false });
    expect(c.rows.find((r) => r.id === "h")!.facts.industry).toMatchObject({ was: "Other", will: "Held", moved: true });
  });

  it("never counts a move against a person's choice, but says so", () => {
    const c = compare([live("p", { industry: "Other", industry_by: "person" })], [trial("p", { industry: "Gambling", service_kind: "consumer", public_body: false })]);
    expect(c.industriesMoved).toBe(0);
    expect(summary("Reader", "event-10", c)).toContain("  Industry: set by a person as Other; tried says Gambling");
  });

  it("leaves out trials saved before these answers were kept", () => {
    const c = compare([live("o", {})], [trial("o", {})]);
    expect(c.factsKept).toBe(0);
    expect(c.industriesMoved).toBe(0);
    expect(c.kindsMoved).toBe(0);
  });

  it("are saved with each trial, and stay admin only", () => {
    const actions = readFileSync("app/actions.ts", "utf8");
    const run = actions.slice(actions.indexOf("export async function runTrial"), actions.indexOf("export async function runBundleTrial"));
    for (const k of ["industry: r.industry,", "service_kind: r.service_kind,", "public_body: r.public_body,"]) expect(run).toContain(k);
    const sql = readFileSync("supabase/migrations/20261231120000_trial_facts.sql", "utf8");
    for (const c of ["industry text", "service_kind text", "public_body boolean"]) expect(sql).toContain(`add column if not exists ${c};`);
    expect(sql).toContain("raise exception 'reader_trials is open to the public';");
    const page = readFileSync("app/admin/trial/page.tsx", "utf8");
    expect(page).toContain("industry, service_kind, public_body, error");
    expect(page).toContain("industry, industry_by, model");
  });
});
