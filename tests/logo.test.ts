import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LogoMark } from "@/app/_ui/logo-mark";

describe("Grace's logo", () => {
  const html = renderToStaticMarkup(createElement(LogoMark));

  it("draws the mark as decoration, so the name beside it is what is read", () => {
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
  });

  it("keeps her colour and her three bars", () => {
    expect(html).toContain('fill="#efc6da"');
    expect(html.match(/<rect/g)).toHaveLength(4);
  });

  it("uses her favicon file as the site icon", () => {
    const icon = readFileSync("app/icon.svg", "utf8");
    expect(icon).toContain("#efc6da");
    expect(icon).toContain('viewBox="0 0 30 30"');
  });
});
