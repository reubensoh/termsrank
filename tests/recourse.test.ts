import { describe, expect, it } from "vitest";
import { applyRecourse, standing, type RecourseAnswer } from "@/lib/recourse";

// Made up clauses only.
const text = [
  "Any dispute with us or any company in our group, about any product, is settled by binding arbitration.",
  "This waiver binds your family members, heirs and anyone who uses your account.",
  "We are not liable for personal injury or death arising from your use of the service.",
  "Our total liability is limited to the amount you paid us in the last twelve months.",
  "You waive any right to a jury trial.",
].join(" ");
const found = (q: { text: string }) => text.includes(q.text);

const silent: RecourseAnswer = { reach_beyond_service: false, reach_binds_others: false, reach_other: "silent", injury_death: "silent", limits: [], quotes: [] };
const q = (tag: RecourseAnswer["quotes"][number]["tag"], t: string) => ({ text: t, section: "Disputes", tag });
const beyond = q("beyond_service", "Any dispute with us or any company in our group, about any product, is settled by binding arbitration.");
const binds = q("binds_others", "This waiver binds your family members, heirs and anyone who uses your account.");
const injury = q("injury_death", "We are not liable for personal injury or death arising from your use of the service.");
const cap = q("cap", "Our total liability is limited to the amount you paid us in the last twelve months.");
const point = (label: "C" | "CC" | "N" | "R" | "X", finding = "It says disputes go to arbitration.", quotes = [{ text: "x", section: "" }]) => ({ n: 7, label, finding, quotes });

describe("the recourse answers", () => {
  it("stand only on a quote found in the text", () => {
    const made = standing({ ...silent, reach_beyond_service: true, quotes: [q("beyond_service", "We may sue your neighbours.")] }, found);
    expect(made.beyondService).toBe(false);
    expect(made.quotes).toEqual([]);
  });

  it("need a quote with their own tag", () => {
    expect(standing({ ...silent, reach_binds_others: true, quotes: [beyond] }, found).bindsOthers).toBe(false);
    expect(standing({ ...silent, reach_binds_others: true, quotes: [binds] }, found).bindsOthers).toBe(true);
  });

  it("keep each limit only with its quote, once", () => {
    expect(standing({ ...silent, limits: ["cap", "cap", "time_limit"], quotes: [cap] }, found).limits).toEqual(["cap"]);
  });
});

describe("point 7 and the recourse rule", () => {
  it.each([
    ["reaches beyond the service", { ...silent, reach_beyond_service: true, quotes: [beyond] }, beyond],
    ["binds others", { ...silent, reach_binds_others: true, quotes: [binds] }, binds],
    ["excludes injury or death", { ...silent, injury_death: "excluded" as const, quotes: [injury] }, injury],
  ])("sets R when a waiver %s, with its quote first and alone", (_why, answer, quote) => {
    const out = applyRecourse(point("N", "It says disputes go to arbitration.", [{ text: "a", section: "" }, { text: "b", section: "" }]), standing(answer, found));
    expect(out.raised).toBe(true);
    expect(out.point.label).toBe("R");
    expect(out.point.quotes).toEqual([{ text: quote.text, section: "Disputes" }]);
    expect(out.point.finding).toBe("It says disputes go to arbitration.");
  });

  it("turns an X into R with no X finding under it", () => {
    for (const finding of ["It says nothing on this point.", "We could not confirm a quote for this point."]) {
      const out = applyRecourse(point("X", finding, []), standing({ ...silent, injury_death: "excluded", quotes: [injury] }, found));
      expect(out.point).toEqual({ n: 7, label: "R", finding: "", quotes: [{ text: injury.text, section: "Disputes" }] });
    }
  });

  it("never moves on a cap, a limit, a jury waiver, kept liability or a waiver for this service alone", () => {
    const answers: RecourseAnswer[] = [
      { ...silent, limits: ["cap"], quotes: [cap] },
      { ...silent, injury_death: "kept", quotes: [injury] },
      { ...silent, reach_other: "this_service", quotes: [q("reach_other", "You waive any right to a jury trial.")] },
    ];
    for (const a of answers) {
      const out = applyRecourse(point("CC"), standing(a, found));
      expect(out.raised).toBe(false);
      expect(out.point.label).toBe("CC");
    }
  });

  it("puts the setting quote first and alone under a reader's R too, without marking it", () => {
    const p = point("R", "It says you waive class actions.", [{ text: "a", section: "" }, { text: "b", section: "" }]);
    expect(applyRecourse(p, standing({ ...silent, reach_beyond_service: true, quotes: [beyond] }, found))).toEqual({
      point: { n: 7, label: "R", finding: "It says you waive class actions.", quotes: [{ text: beyond.text, section: "Disputes" }] },
      raised: false,
    });
  });

  it("leaves any label alone when no setting answer stands", () => {
    const p = point("R");
    expect(applyRecourse(p, standing(silent, found))).toEqual({ point: p, raised: false });
  });
});
