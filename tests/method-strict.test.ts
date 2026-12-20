import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { METHOD_BUSINESS, METHOD_ENDS, METHOD_STANDARD, METHOD_STRICT } from "@/lib/copy";
import { PROMPT_VERSION } from "@/lib/versions";

const { default: Method } = await import("@/app/method/page");

describe("the method page", () => {
  it("says the stricter rules, under the prompt that uses them", () => {
    const html = renderToStaticMarkup(Method());
    expect(html).toContain("<h2>Opt-outs and licences</h2>");
    for (const line of METHOD_STRICT) expect(html).toContain(line);
    expect(html).toContain(`Prompt ${PROMPT_VERSION}.`);
    expect(PROMPT_VERSION).toBe("event-8");
  });

  it("says the one standard, marks No promise either way at 35, and never calls the standard the law (21 Dec 2026)", () => {
    const html = renderToStaticMarkup(Method());
    expect(html).toContain("<h2>The standard</h2>");
    for (const line of [...METHOD_STANDARD, ...METHOD_BUSINESS, ...METHOD_ENDS]) expect(html).toContain(line);
    expect(html).toContain("No promise either way: 35 marks");
    expect(html).toContain("Do they sell your data, share it, or track you?");
    expect(html).not.toContain("Where the middle sits");
    expect(html).not.toContain("The middle is what the law already expects.");
    for (const line of [...METHOD_STANDARD, ...METHOD_BUSINESS, ...METHOD_ENDS, ...METHOD_STRICT]) {
      expect(line.split(/[.?!]\s*/).filter(Boolean).every((s) => s.trim().split(/\s+/).length <= 10)).toBe(true);
      expect(line).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
