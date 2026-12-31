import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV } from "@/lib/copy";
import { needs, needsYou, needsYouCount, type NeedsDoc } from "@/lib/needs-you";

const doc = (over: Partial<NeedsDoc> = {}): NeedsDoc => ({
  status: "done",
  error: null,
  industry: "Games",
  awaiting_check: false,
  region_flag: null,
  parent_flag: null,
  points: [],
  ...over,
});

describe("the count beside Admin (the PO, 29 Dec 2026)", () => {
  it("counts what the admin list's Needs you counts", () => {
    expect(needsYou(doc())).toBe(false);
    expect(needs(doc({ awaiting_check: true })).publish).toBe(true);
    expect(needsYou(doc({ awaiting_check: true, industry: "Held" }))).toBe(false);
    expect(needs(doc({ error: "boom" })).failed).toBe(true);
    expect(needsYou(doc({ status: "failed", error: "boom" }))).toBe(false);
    expect(needs(doc({ region_flag: "check" })).region).toBe(true);
    expect(needs(doc({ parent_flag: "check" })).parent).toBe(true);
    expect(needs(doc({ points: [{ n: 7, raised_by_rule: true }] })).recourse).toBe(true);
    // 31 Dec 2026: a reading would move it out of Gambling or Adult, and only a person may.
    expect(needs(doc({ industry: "Gambling", industry_suggested: "Other" })).industry).toBe(true);
    expect(needs(doc({ industry: "Gambling" })).industry).toBe(false);
  });

  it("reads the documents with the server key, and shows no count if that fails", async () => {
    const ok = { from: () => ({ select: async () => ({ data: [doc({ awaiting_check: true }), doc(), doc({ error: "x" })], error: null }) }) };
    expect(await needsYouCount(ok as never)).toBe(2);
    const bad = { from: () => ({ select: async () => ({ data: null, error: { message: "no" } }) }) };
    expect(await needsYouCount(bad as never)).toBeNull();
  });

  it("shows on the Admin link for admins only, and the admin list uses the same tests", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toContain("viewer?.isAdmin ? needsYouCount() : null,");
    expect(layout).toContain("{waiting ? ADMIN_NAV.count(waiting) : ADMIN_NAV.link}");
    expect(ADMIN_NAV.count(4)).toBe("Admin (4)");
    expect(ADMIN_NAV.label(1)).toBe("Admin, 1 document needs you");
    expect(readFileSync("app/admin/page.tsx", "utf8")).toContain("const n = needs(d as unknown as NeedsDoc);");
  });
});

describe("the count beside Admin after an admin acts (the review, 30 Dec 2026)", () => {
  it("redraws the masthead after every admin action, so the count never waits for a full reload", () => {
    const src = readFileSync("app/actions.ts", "utf8");
    expect(src).toContain('const freshMasthead = () => revalidatePath("/", "layout");');
    const guard = 'if (!viewer?.isAdmin) redirect("/");';
    const guards = src.split(guard).length - 1;
    expect(guards).toBeGreaterThan(0);
    expect(src.split(`${guard}\n  freshMasthead();`).length - 1).toBe(guards);
  });
});
