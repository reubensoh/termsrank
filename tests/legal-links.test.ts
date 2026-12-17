import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ ready: false }));
vi.mock("next/font/google", () => ({ Public_Sans: () => ({ variable: "" }), Source_Serif_4: () => ({ variable: "" }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/lib/supabase/server", () => ({ getViewer: async () => null }));
vi.mock("@/app/sign-in/actions", () => ({ signOut: vi.fn() }));
vi.mock("@/lib/legal", () => ({ legalReady: () => state.ready }));
const { default: Layout } = await import("@/app/layout");
const html = async () => renderToStaticMarkup(await Layout({ children: null } as never));

describe("the footer's maker line", () => {
  it("links our company's name to its own site", async () => {
    expect(await html()).toContain('Made by <a href="https://www.regal-pines.com/" target="_blank" rel="noopener">Regal Pines</a>.');
  });
});

describe("the footer's legal links", () => {
  beforeEach(() => {
    state.ready = false;
  });
  it("are not there until both pages are ready", async () => {
    expect(await html()).not.toMatch(/href="\/(privacy|terms)"/);
    state.ready = true;
    expect(await html()).toMatch(/href="\/privacy">Privacy<\/a><a href="\/terms">Terms</);
  });
});
