import { isHidden } from "./industries";
import { serverClient } from "./supabase/server";

// What asks something of an admin, document by document: the same tests the admin list's "Needs you" uses, so the
// count beside Admin in the masthead (the PO, 29 Dec 2026) always matches that list.
export type NeedsDoc = {
  status: string;
  error: string | null;
  industry: string | null;
  awaiting_check: boolean;
  region_flag: string | null;
  parent_flag: string | null;
  industry_suggested?: string | null;
  points?: { n: number; raised_by_rule: boolean }[] | null;
};

export const needs = (d: NeedsDoc) => ({
  // A held document is hidden whatever happens, so waiting to publish asks nothing of anyone (the PO, 22 Dec 2026).
  publish: d.awaiting_check && d.status === "done" && !isHidden(d.industry),
  // Only a published document whose fresh reading failed: a failed link needs no one (the PO, 22 Dec 2026).
  failed: d.status !== "failed" && !!d.error,
  region: !!d.region_flag,
  parent: !!d.parent_flag,
  // Point 7 labelled by the recourse rule, for a person to check against the quote.
  recourse: !!d.points?.some((p) => p.n === 7 && p.raised_by_rule),
  // A reading would move it out of Gambling or Adult, and only a person may (31 Dec 2026).
  industry: !!d.industry_suggested,
});

export const needsYou = (d: NeedsDoc) => Object.values(needs(d)).some(Boolean);

export const NEEDS_COLUMNS = "status, error, industry, industry_suggested, awaiting_check, region_flag, parent_flag, points(n, raised_by_rule)";

// How many documents need an admin now. Read with the server key; called only for an admin. A failure shows no count,
// never a wrong one.
export async function needsYouCount(db: Pick<ReturnType<typeof serverClient>, "from"> = serverClient()): Promise<number | null> {
  const { data, error } = await db.from("documents").select(NEEDS_COLUMNS);
  if (error) return null;
  return ((data ?? []) as NeedsDoc[]).filter(needsYou).length;
}
