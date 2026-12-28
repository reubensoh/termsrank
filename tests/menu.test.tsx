import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MENU } from "@/lib/copy";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
const { Menu } = await import("@/app/_ui/menu");

// The PO, 28 Dec 2026: the masthead links sit behind one button on a phone. The word "Menu", not an icon (the CMO).
describe("the masthead menu", () => {
  it("draws a closed button that names the links it opens", () => {
    const html = renderToStaticMarkup(<Menu><a href="/mission">Mission</a></Menu>);
    expect(MENU).toBe("Menu");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="site-nav"');
    expect(html).toContain('<nav id="site-nav">');
    expect(html).toContain(">Menu</button>");
  });

  it("wraps every masthead link in the layout", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout.indexOf("<Menu>")).toBeLessThan(layout.indexOf('href="/mission"'));
    expect(layout.indexOf("</Menu>")).toBeGreaterThan(layout.indexOf("Sign in"));
  });

  it("shows the button only on narrow screens, the links always on wide ones", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".menu-button { display: none;");
    expect(css).toMatch(/@media \(max-width: 820px\) \{[^}]*\.mast \.wrap[^]*\.menu-button \{ display: inline-block; \}[^]*\.mast nav\.open \{ display: flex; \}/);
  });
});
