import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const where = { path: "/" };
vi.mock("next/navigation", () => ({ usePathname: () => where.path }));
const { NavLink } = await import("@/app/_ui/nav-link");

const render = (href: string) => renderToStaticMarkup(createElement(NavLink, { href }, "Link"));

describe("masthead links", () => {
  it("mark the page you are on", () => {
    where.path = "/method";
    expect(render("/method")).toContain('aria-current="page"');
  });

  it("leave other pages unmarked", () => {
    where.path = "/method";
    expect(render("/sign-in")).not.toContain("aria-current");
    where.path = "/";
    expect(render("/method")).not.toContain("aria-current");
  });
});
