import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/run-reading", () => ({ runReading: vi.fn() }));
const { leftOut } = await import("../scripts/reread");

// Hostnames only: nothing is fetched. Telegram's own hosts must appear, since counsel's ruling names Telegram.
describe("the one re-read", () => {
  it("leaves Telegram out, as counsel ruled", () => {
    for (const url of ["https://telegram.org/tos", "https://www.telegram.org/privacy", "https://telegram.org./tos", "https://t.me/terms", "https://telegram.me/x"])
      expect(leftOut(url)).toBe(true);
  });

  it("reads everyone else", () => {
    for (const url of ["https://shop.test/terms", "https://nottelegram.test/tos", "https://telegram.org.test/tos"]) expect(leftOut(url)).toBe(false);
  });
});
