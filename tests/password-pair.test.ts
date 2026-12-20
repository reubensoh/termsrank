import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { PasswordPair } from "@/app/_ui/password-pair";
import { ACCOUNT } from "@/lib/copy";

const labels = { password: ACCOUNT.newPassword, again: ACCOUNT.again, match: ACCOUNT.match };

describe("a new password typed twice", () => {
  it("has both fields, and says nothing before anything is typed", () => {
    const html = renderToStaticMarkup(createElement(PasswordPair, { min: 8, labels }));
    expect(html).toContain('name="password"');
    expect(html).toContain('name="again"');
    expect(html).not.toContain(ACCOUNT.match);
  });

  it("is used on both pages that set a password, with the signed words", () => {
    for (const page of ["app/account/reset/page.tsx", "app/account/page.tsx"]) {
      const s = readFileSync(page, "utf8");
      expect(s).toContain("<PasswordPair min={MIN_PASSWORD}");
      expect(s).toContain("match: ACCOUNT.match");
    }
  });

  it("holds the form back while the two differ, and says why", () => {
    const s = readFileSync("app/_ui/password-pair.tsx", "utf8");
    expect(s).toContain("setCustomValidity(differ ? labels.match");
    expect(s).toContain('role="alert"');
  });
});
