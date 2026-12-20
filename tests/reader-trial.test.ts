import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEXT_VALUE, VALUE } from "@/lib/questions";
import { NEXT_VERSION, SYSTEM_NEXT } from "@/lib/reading-next";
import { PROMPT_VERSION } from "@/lib/versions";
import { compare, type TrialDoc } from "@/lib/trial";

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
  it("are a new version, used beside the live one, not instead of it", () => {
    expect(NEXT_VERSION).toBe("event-8");
    expect(PROMPT_VERSION).toBe("event-7");
    expect(VALUE).toEqual({ C: 1, CC: 0.75, N: 0.5, X: 0.25, R: 0 });
    expect(NEXT_VALUE).toEqual({ C: 1, CC: 0.75, N: 0.35, X: 0.25, R: 0 });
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

  it("judge question 5 on material changes, with counsel's refinements (20 Dec 2026)", () => {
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

  it("never count a general transfer of the whole agreement as passing the licence on (the PO, 20 Dec 2026)", () => {
    expect(SYSTEM_NEXT).toContain("A clause letting the company transfer the whole agreement to another business, such as in a merger or sale, does not make the licence sublicensable or transferable: the successor takes the same licence with the same limits, and the finding leaves that clause out.");
  });

  it("ask for no clarity mark, and keep label words out of findings", () => {
    expect(SYSTEM_NEXT).not.toContain("CLARITY");
    expect(SYSTEM_NEXT).toContain("Give any figure, period, fee or place in the document's own words.");
    expect(SYSTEM_NEXT).toContain('A finding never uses the label names or judges the company');
  });
});

describe("the trial comparison", () => {
  it("counts the labels and places that move, using the new marks only for the candidate", () => {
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
    expect(b.now).toBe(50);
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
    expect(run).toContain('readDocument(body.get(d.id)!, d.url, "next")');
    expect(run).not.toContain("save_reading");
    const page = readFileSync("app/admin/trial/page.tsx", "utf8");
    expect(page).toContain('if (!viewer?.isAdmin) redirect("/");');
    const sql = readFileSync("supabase/migrations/20261220180000_reader_trials.sql", "utf8");
    expect(sql).toContain("revoke all on public.reader_trials from anon, authenticated;");
  });

  it("send the right instructions and schema for each version", () => {
    const reading = readFileSync("lib/reading.ts", "utf8");
    expect(reading).toContain('system: version === "next" ? SYSTEM_NEXT : SYSTEM,');
    expect(reading).toContain('format: zodOutputFormat(version === "next" ? ReadingNext : Reading)');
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
