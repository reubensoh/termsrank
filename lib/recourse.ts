// Point 7's recourse rule (counsel, filed a6b68adbe; earlier e6d820868 and bb0fb8582). The reader answers the two
// recourse questions as fields, each with tagged quotes. An answer stands only on a quote found in the text. When a
// stance-setting answer stands (a waiver that reaches beyond the service, or binds others, or an exclusion of
// liability for death or personal injury), point 7 is R, whatever label the reader gave.

export const LIMITS = ["cap", "excluded_loss", "money_paid_only", "time_limit", "indemnity"] as const;
export const TAGS = ["beyond_service", "binds_others", "reach_other", "injury_death", ...LIMITS] as const;

export type Limit = (typeof LIMITS)[number];
export type Tag = (typeof TAGS)[number];
export type TaggedQuote = { text: string; section: string; tag: Tag };

export type RecourseAnswer = {
  reach_beyond_service: boolean;
  reach_binds_others: boolean;
  reach_other: "this_service" | "no_waiver" | "silent";
  injury_death: "excluded" | "kept" | "silent";
  limits: Limit[];
  quotes: TaggedQuote[];
};

// What stands after every quote is checked. Stored with the reading, for the person who checks it.
export type Recourse = {
  beyondService: boolean;
  bindsOthers: boolean;
  reachOther: RecourseAnswer["reach_other"];
  injuryDeath: RecourseAnswer["injury_death"];
  limits: Limit[];
  quotes: TaggedQuote[];
};

export function standing(answer: RecourseAnswer, found: (q: { text: string }) => boolean): Recourse {
  const quotes = answer.quotes.filter(found);
  const has = (tag: Tag) => quotes.some((q) => q.tag === tag);
  return {
    beyondService: answer.reach_beyond_service && has("beyond_service"),
    bindsOthers: answer.reach_binds_others && has("binds_others"),
    reachOther: answer.reach_other !== "silent" && has("reach_other") ? answer.reach_other : "silent",
    injuryDeath: answer.injury_death !== "silent" && has("injury_death") ? answer.injury_death : "silent",
    limits: answer.limits.filter((l, i, all) => all.indexOf(l) === i && has(l)),
    quotes,
  };
}

// The quote that sets R, if any: reach beyond the service, then binding others, then an injury or death exclusion.
export function settingQuote(r: Recourse) {
  const first = (tag: Tag) => r.quotes.find((q) => q.tag === tag) ?? null;
  return (r.beyondService && first("beyond_service")) || (r.bindsOthers && first("binds_others")) || (r.injuryDeath === "excluded" && first("injury_death")) || null;
}

type Point = { n: number; label: "C" | "CC" | "N" | "R" | "X"; finding: string; quotes: { text: string; section: string }[] };

// Sets point 7 to R when a stance-setting answer stands. Counsel's conditions (a6b68adbe, Q2):
// an X from the reader, or one the code set for want of a quote, becomes R too; no X finding ever shows under R;
// the setting quote shows first and alone, so the two-quote cap can never drop it. That holds when the reader said R
// too; "raised" is true only when the rule changed the label.
export function applyRecourse(point: Point, r: Recourse): { point: Point; raised: boolean } {
  const q = settingQuote(r);
  if (!q) return { point, raised: false };
  return {
    point: { n: point.n, label: "R", finding: point.label === "X" ? "" : point.finding, quotes: [{ text: q.text, section: q.section }] },
    raised: point.label !== "R",
  };
}
