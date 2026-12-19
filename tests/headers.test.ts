import { expect, it } from "vitest";
import config from "@/next.config";

it("no other site may frame a page, and the server does not name its software", async () => {
  const [all] = await config.headers!();
  expect(all.source).toBe("/:path*");
  const sent = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  expect(sent["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  expect(sent).toMatchObject({ "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff" });
  expect(config.poweredByHeader).toBe(false);
});
