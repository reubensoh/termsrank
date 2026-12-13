import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The design skill's rules that a stylesheet can break. Brief 3, 11 Dec 2026.
const css = readFileSync("app/globals.css", "utf8");
const tokens = css.match(/:root\s*{[^}]*--paper:[^}]*}/)?.[0] ?? "";
const rest = css.replace(tokens, "");

describe("the stylesheet", () => {
  it("defines the nine palette tokens with the skill's light values", () => {
    const want = {
      paper: "#f7f6f2",
      "paper-2": "#edebe4",
      ink: "#1d2738",
      "ink-2": "#3e4859",
      "ink-3": "#5e6778",
      rule: "#d8d4ca",
      track: "#e1ded5",
      hl: "rgba(242, 104, 178, 0.36)",
      edge: "#d3cfc4",
    };
    for (const [name, value] of Object.entries(want)) expect(tokens).toContain(`--${name}: ${value};`);
  });

  it("uses no colour outside the tokens", () => {
    expect(rest).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(rest).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/i);
    expect(rest).not.toMatch(/:[^;{}]*\b(red|green|orange|amber|yellow|blue|pink|purple|white|black|grey|gray)\b/i);
  });

  it("never sets type under 12.5px", () => {
    const sizes = [...css.matchAll(/font(?:-size)?:[^;{}]*?([\d.]+)px/g)].map((m) => Number(m[1]));
    // Relative sizes only inside the table, where they scale off its large figures (the "=" and the sort arrow).
    for (const rule of css.matchAll(/([^{}]+){([^}]*font(?:-size)?:[^;{}]*\d(?:r?em)\b[^}]*)}/g)) {
      expect(rule[1].trim()).toMatch(/^\.board /);
      expect(rule[2]).not.toMatch(/rem\b/);
    }
    expect(sizes.length).toBeGreaterThan(0);
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(12.5);
  });

  it("draws a 2px ink focus ring", () => {
    expect(css).toMatch(/:focus-visible\s*{\s*outline:\s*2px solid var\(--ink\)/);
  });

  it("gives the search field a focus ring, since the field itself draws none", () => {
    expect(css).toMatch(/\.search:has\(input:focus-visible\)\s*{\s*outline:\s*2px solid var\(--ink\)/);
  });

  it("lets the masthead wrap, so a narrow phone never scrolls sideways", () => {
    expect(css).toMatch(/\.mast \.wrap\s*{[^}]*flex-wrap:\s*wrap/);
  });

  it("stops every animation when the visitor asks for reduced motion", () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\)\s*{([\s\S]*?)\n}/)?.[1] ?? "";
    expect(block).toMatch(/animation:\s*none/);
    expect(block).toMatch(/transition:\s*none/);
  });

  it("draws the highlighter as a static mark, never animated", () => {
    const mark = css.match(/\nmark\s*{[^}]*}/)?.[0] ?? "";
    expect(mark).toContain("linear-gradient(var(--hl), var(--hl))");
    expect(mark).toContain("box-decoration-break: clone");
    expect(mark).not.toMatch(/animation|transition/);
  });

  it("keeps the highlighter pink to the mark alone", () => {
    const uses = [...rest.matchAll(/var\(--hl\)/g)].length;
    const inMark = [...(css.match(/\nmark\s*{[^}]*}/)?.[0] ?? "").matchAll(/var\(--hl\)/g)].length;
    expect(uses).toBe(inMark);
  });
});
