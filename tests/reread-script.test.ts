import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/run-reading", () => ({ runReading: vi.fn() }));
const { leftOut } = await import("../lib/left-out");

// Hostnames only: nothing is fetched. Pin moved 1 Jan 2027: Telegram was cleared to be read, so no real site is left
// out. The guard stays, tested on a reserved name.
describe("the one re-read", () => {
  it("leaves out a site on the list, its subdomains and a trailing dot included", () => {
    for (const url of ["https://left-out.test/tos", "https://www.left-out.test/privacy", "https://left-out.test./tos"]) expect(leftOut(url)).toBe(true);
  });

  it("reads everyone else, Telegram included", () => {
    for (const url of ["https://shop.test/terms", "https://notleft-out.test/tos", "https://left-out.test.example/tos", "https://telegram.org/tos", "https://telegram.org/privacy", "https://t.me/terms"])
      expect(leftOut(url)).toBe(false);
  });
});
