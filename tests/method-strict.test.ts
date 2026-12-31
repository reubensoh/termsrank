import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLARITY_METHOD_INTRO, EQUAL_SCORES, METHOD_BUSINESS, METHOD_CHECK, METHOD_ENDS, METHOD_PAGE, METHOD_SCOPE, METHOD_STANDARD, METHOD_STRICT, ORIGIN_LINE } from "@/lib/copy";
import { PROMPT_VERSION } from "@/lib/versions";
import { EXPECTED, POINTS } from "@/lib/questions";

const { default: Method } = await import("@/app/method/page");
const html = () => renderToStaticMarkup(Method()).replace(/&#x27;/g, "'");

describe("the method page", () => {
  // Moved 23 Dec 2026: the page is now five blocks, after an outside review. Pin moved 1 Jan 2027: six, with companies
  // after the standard.
  it("comes in six blocks: in short, the questions, the standard, companies, clarity, and how a reading is made", () => {
    const heads = [...html().matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(heads).toEqual([METHOD_PAGE.short, METHOD_PAGE.questions, "The standard", "Companies", "Clarity", METHOD_PAGE.making]);
  });

  it("says the score in short first: the scale, the sum, equal scores and what it takes to rank", () => {
    const page = html();
    const first = page.slice(page.indexOf(`<h2>${METHOD_PAGE.short}</h2>`), page.indexOf(`<h2>${METHOD_PAGE.questions}</h2>`));
    expect(first).toContain(METHOD_ENDS.join(" "));
    expect(first).toContain("Score = marks earned ÷ points marked. Out of 100.");
    expect(first).toContain(`All questions weigh the same. ${EQUAL_SCORES}`);
    expect(first).toContain("marked points to be ranked.");
  });

  it("puts the eight questions in a table, marked for each kind of document", () => {
    const page = html();
    for (const p of POINTS) expect(page).toContain(`<td>${p.q}</td>`);
    const marked = (page.match(new RegExp(`>${METHOD_PAGE.cols.marked}<`, "g")) ?? []).length;
    expect(marked).toBe(EXPECTED.terms.length + EXPECTED.privacy.length);
  });

  it("says we rank only each service's main terms and privacy policy (21 Dec 2026)", () => {
    expect(html()).toContain(METHOD_SCOPE.map((l) => `<p>${l}</p>`).join(""));
  });

  it("says the stricter rules, with the questions", () => {
    const page = html();
    expect(page).toContain("<h3>Opt-outs and licences</h3>");
    for (const line of METHOD_STRICT) expect(page).toContain(line);
    expect(PROMPT_VERSION).toBe("event-11"); // Pin moved 31 Dec 2026.
  });

  it("says the one standard, marks No promise either way at 35, and never calls the standard the law (21 Dec 2026)", () => {
    const page = html();
    expect(page).toContain("<h2>The standard</h2>");
    for (const line of [...METHOD_STANDARD, ...METHOD_BUSINESS, ...METHOD_ENDS]) expect(page).toContain(line);
    expect(page).toContain('<td>No promise either way</td><td class="num">35</td>');
    expect(page).not.toContain("Where the middle sits");
    expect(page).not.toContain("The middle is what the law already expects.");
    for (const line of [...METHOD_STANDARD, ...METHOD_BUSINESS, ...METHOD_ENDS, ...METHOD_STRICT]) {
      expect(line.split(/[.?!]\s*/).filter(Boolean).every((s) => s.trim().split(/\s+/).length <= 10)).toBe(true);
      expect(line).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("puts clarity's measures in one table, with each one's weight", () => {
    const page = html();
    expect(page).toContain(CLARITY_METHOD_INTRO.join(" "));
    for (const cell of ["Grade 8 or lower", "Grade 18 or higher", "15 or fewer", "35 or more", "10 minutes or less", "60 or more", "6 or more", "Any defined term"]) expect(page).toContain(`<td>${cell}</td>`);
    expect(page).toContain("<td>Twice</td>");
    expect(page).toContain("<td>Half</td>");
  });

  it("says how a reading is made, and leaves the event line and version strings off (23 Dec 2026)", () => {
    const page = html();
    const last = page.slice(page.indexOf(`<h2>${METHOD_PAGE.making}</h2>`));
    expect(last).toContain(METHOD_CHECK.map((l) => `<p>${l}</p>`).join(""));
    expect(last).toContain("<p>A reading says whether we checked it.</p>");
    expect(last).toContain("A reading is not legal advice.");
    expect(page).not.toContain(ORIGIN_LINE);
    expect(page).not.toContain(`Prompt ${PROMPT_VERSION}.`);
    expect(page).not.toMatch(/[\u2013\u2014]/);
  });
});
