import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/copy";
import { placeAll, readView, visibleRows, type Scored } from "@/lib/league";

// Made up documents only.
const doc = (id: string, value: number, clarity: number | null, company = id): Scored => ({
  id,
  company,
  title: "Terms",
  doc_type: "terms",
  service_kind: "consumer",
  score: { value, ranked: true },
  clarity,
});

describe("clarity in the table", () => {
  const rows = placeAll([doc("a", 60, 40), doc("b", 70, 50), doc("c", 60, 80), doc("d", 60, null), doc("e", 50, 95)]);

  it("orders equal scores clearest first, keeping the shared place; one not measured comes last in it", () => {
    expect(rows.map((r) => [r.id, r.rank, r.shared])).toEqual([
      ["b", 1, false],
      ["c", 2, true],
      ["a", 2, true],
      ["d", 2, true],
      ["e", 5, false],
    ]);
  });

  it("lists equal scores clearest first when lowest scores come first too", () => {
    expect(visibleRows({ key: "consumer-terms", rows, median: null }, { order: "asc", show: 20 }).rows.map((r) => r.id)).toEqual(["e", "c", "a", "d", "b"]);
  });

  it("can list the clearest first, with places still by score", () => {
    const { rows: clear } = visibleRows({ key: "consumer-terms", rows, median: null }, { order: "clear", show: 20 });
    expect(clear.map((r) => [r.id, r.rank])).toEqual([["e", 5], ["c", 2], ["b", 1], ["a", 2], ["d", 2]]);
    expect(readView({ order: "clear" }).order).toBe("clear");
    expect(readView({ order: "anything" }).order).toBe("desc");
  });

  it("shows a plain figure with a sort link, never a bar", () => {
    const page = readFileSync("app/page.tsx", "utf8");
    // The row moved into the open row component (21 Dec 2026); the figure is still plain text with no bar.
    expect(page).toContain('clarity: d.clarity != null ? d.clarity.toFixed(1) : "",');
    expect(readFileSync("app/_ui/board-rows.tsx", "utf8")).toContain('<td className="cl num">{d.clarity}</td>');
    expect(page).toContain('aria-sort={order === "clear" ? "descending" : undefined}');
  });

  it("says how clarity is used, on the method page and each document page", () => {
    expect(copy.EQUAL_SCORES).toBe("Equal scores share a place. The clearer document comes first.");
    expect(copy.CLARITY_NOT_RANKED).toBe("It only orders documents with equal scores.");
    expect(readFileSync("app/method/page.tsx", "utf8")).toContain("All questions weigh the same. {EQUAL_SCORES}");
  });
});
