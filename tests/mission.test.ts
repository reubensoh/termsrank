import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MISSION, SUPPORT } from "@/lib/mission";
import { MISSION_NAV } from "@/lib/copy";
import Page from "@/app/mission/page";

// The mission page (the PO, 25 Dec 2026): a spoken word piece, so the 10 word guide does not apply to it.
const all = [...MISSION.before, MISSION.open.lead + MISSION.open.link + MISSION.open.end, MISSION.mission.lead + MISSION.mission.bold, MISSION.close];

describe("the mission page", () => {
  it("keeps the PO's words exactly", () => {
    expect(MISSION.title).toBe("Why TermsRank exists");
    expect(all[0]).toBe("We believe that the least we owe each other, in any agreement, is clarity.");
    expect(all.at(-2)).toBe(
      "Ultimately, our mission is a simple one: to make transparency the norm in every agreement, for the benefit of both humans and the machines acting on their behalf.",
    );
    expect(all.at(-1)).toBe("Better terms are possible. Let's make them the default.");
    expect(all).toHaveLength(12);
  });

  it("has no dashes and none of the banned words", () => {
    for (const s of [MISSION.title, ...all, MISSION_NAV])
      expect(s).not.toMatch(/[–—]| - |\b(worst|bad|dangerous|red flag|avoid|unsafe|safe|trust|badge|seal|certified|approved|verified|meets the standard)\b/i);
  });

  it("links 'happy to be corrected' to the support address, and sets the mission in bold", () => {
    const html = renderToStaticMarkup(Page());
    expect(html).toContain(`<a href="mailto:${SUPPORT}">happy to be corrected</a>.`);
    expect(html).toContain(`<strong>${MISSION.mission.bold}</strong>`);
    expect(html).toContain("<h1>Why TermsRank exists</h1>");
  });

  it("keeps every line in its signed order, centred like the home page (26 Dec 2026)", () => {
    const html = renderToStaticMarkup(Page());
    const text = html.replace(/<\/?(a|strong)\b[^>]*>/g, "").replace(/<[^>]+>/g, "\n").replace(/&#x27;/g, "'").replace(/\n+/g, " ").replace(/\s+/g, " ");
    let at = 0;
    for (const line of all) {
      const i = text.indexOf(line, at);
      expect(i, line).toBeGreaterThan(-1);
      at = i + line.length;
    }
    expect(html).toContain('<article class="mission">');
    expect(html).toContain('<div class="kicker">Mission</div>');
  });

  it("is linked from the masthead", () => {
    expect(readFileSync("app/layout.tsx", "utf8")).toContain('<NavLink href="/mission">{MISSION_NAV}</NavLink>');
  });
});
