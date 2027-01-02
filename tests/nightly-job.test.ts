import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The PO, 2 Jan 2027: no automatic rereads, and no nightly fetch of companies' terms either. A reading is refreshed
// only when a person asks for it. The nightly job keeps its other work, none of which calls the AI.
describe("the nightly job fetches no terms and reads nothing again", () => {
  const route = readFileSync("app/api/change-check/route.ts", "utf8");

  it("has no change check left to call", () => {
    expect(existsSync("lib/change-check.ts")).toBe(false);
    expect(route).not.toContain("runChangeCheck");
    expect(route).not.toContain("runReading");
    expect(route).not.toContain("fetchPage");
  });

  it("keeps its other work, on the same schedule", () => {
    for (const step of ["recordPlaces()", "recheckOld(", "regionsFromAddresses(", "deleteOrphans(", "syncIndexNow()", "readWaiting()"]) {
      expect(route, step).toContain(step);
    }
    expect(JSON.parse(readFileSync("vercel.json", "utf8")).crons).toEqual([{ path: "/api/change-check", schedule: "0 19 * * *" }]);
  });

  it("leaves no admin list of pages showing an earlier version", () => {
    expect(readFileSync("app/admin/page.tsx", "utf8")).not.toContain("swap_back");
    expect(readFileSync("app/actions.ts", "utf8")).not.toContain("keepLiveReading");
    expect(readFileSync("lib/run-reading.ts", "utf8")).not.toContain("changed_seen_at");
  });
});
