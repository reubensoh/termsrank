import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MENU, MENU_CLOSE } from "@/lib/copy";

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

  it("says Close once open, and closes on a tap outside it (29 Dec 2026)", () => {
    expect(MENU_CLOSE).toBe("Close");
    const src = readFileSync("app/_ui/menu.tsx", "utf8");
    expect(src).toContain("{open ? MENU_CLOSE : MENU}");
    expect(src).toContain('document.addEventListener("pointerdown", away);');
    expect(src).toContain('document.removeEventListener("pointerdown", away);');
  });

  it("keeps the button's word on the page's edge and its focus ring on the screen (29 Dec 2026)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const button = css.match(/\.menu-button \{ display: none;[^}]*\}/)?.[0] ?? "";
    expect(button).toContain("padding: 12px;");
    expect(button).toContain("margin-right: -12px;");
    expect(css).toContain(".menu-button:focus-visible { outline-offset: -4px; }");
  });

  it("gives Your account a full row in the open menu, like every other link (29 Dec 2026)", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const phone = css.slice(css.indexOf(".menu-button { display: inline-block; }"));
    expect(phone.slice(0, phone.indexOf("\n}\n"))).toContain(".mast nav .who-am-i { max-width: none; color: var(--ink-2); }");
  });
});
