import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

// Security items: the secret client is server only (audit 18), and two headers (review L7, 26 Dec 2026).
describe("server only and headers", () => {
  it("the file holding the secret key is marked server only", () => {
    expect(readFileSync("lib/supabase/server.ts", "utf8")).toMatch(/^\/\/.*\nimport "server-only";/);
  });

  it("every page sends HSTS and a Permissions-Policy", async () => {
    const all = await nextConfig.headers!();
    const every = all.find((h) => h.source === "/:path*" && !h.has)!.headers;
    const get = (k: string) => every.find((h) => h.key === k)?.value;
    expect(get("Strict-Transport-Security")).toBe("max-age=63072000");
    expect(get("Permissions-Policy")).toContain("camera=()");
    expect(get("Permissions-Policy")).toContain("geolocation=()");
  });
});
