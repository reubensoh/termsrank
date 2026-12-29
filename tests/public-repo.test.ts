import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// This repository is public. Comments, tests and scripts say what a rule is and when it came in, never who advised it
// (29 Dec 2026). The banned words test lists such words on purpose, and this file names the pattern, so both are left
// out. "(legal)" in code is a variable, not a credit.
const CREDIT = /counsel|\blawyers?\b|\(legal(,|\)\.)|\blegal's\b|legal read/i;
const SKIP = new Set(["tests/checked.test.ts", "tests/public-repo.test.ts"]);

describe("the public repo", () => {
  it("credits no adviser in code, tests or scripts", () => {
    const files = execFileSync("git", ["ls-files", "app", "lib", "scripts", "tests", "supabase", "CHANGELOG.md"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !SKIP.has(f) && /\.(ts|tsx|js|mjs|sql|css|json|md)$/.test(f));
    const hits = files.flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .flatMap((line, i) => (CREDIT.test(line) ? [`${f}:${i + 1}`] : [])),
    );
    expect(hits).toEqual([]);
  });
});
