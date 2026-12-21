import { describe, expect, it } from "vitest";
import { addressKey, cleanAddress, findByAddress, textHash } from "@/lib/repeats";

// Made up addresses only.
describe("the repeat check's addresses (21 Dec 2026)", () => {
  it("treats addresses that differ only in www, a closing slash, parameter order, tracking or a #part as one", () => {
    const one = addressKey("https://shop.test/legal/tos");
    for (const same of [
      "https://www.shop.test/legal/tos",
      "https://shop.test/legal/tos/",
      "https://WWW.Shop.Test/legal/tos/#section-2",
      "https://shop.test/legal/tos?utm_source=mail&utm_campaign=x",
      "https://shop.test/legal/tos?gclid=1&fbclid=2",
    ])
      expect(addressKey(same)).toBe(one);
    expect(addressKey("https://shop.test/p?b=2&a=1")).toBe(addressKey("https://shop.test/p?a=1&b=2&utm_medium=x"));
  });

  it("keeps apart what can be a different page", () => {
    const one = addressKey("https://shop.test/legal/tos");
    for (const other of ["https://shop.test/legal/privacy", "https://shop.test/legal/TOS", "https://help.shop.test/legal/tos", "https://shop.test/legal/tos?lang=fr", "https://shop.test/legal"])
      expect(addressKey(other)).not.toBe(one);
  });

  it("stores an address without its tracking or #part, and keeps the rest as given", () => {
    expect(cleanAddress("https://www.shop.test/Legal/tos/?utm_source=a&lang=en#top")).toBe("https://www.shop.test/Legal/tos/?lang=en");
  });

  it("fingerprints a text the way the database does (sha256, UTF-8, hex)", () => {
    expect(textHash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(textHash("é")).not.toBe(textHash("e"));
  });

  it("finds the document we hold at the same address, and follows a repeat to the one it repeats", async () => {
    const rows = [
      { id: "a", slug: "shop-terms", url: "https://www.shop.test/legal/tos/", same_as: null },
      { id: "b", slug: "shop-terms-again", url: "https://shop.test/legal/tos?utm_source=x", same_as: "a" },
      { id: "c", slug: "shop-privacy", url: "https://shop.test/legal/privacy", same_as: null },
    ];
    const asked: string[] = [];
    const db = {
      from: () => ({
        select: () => ({
          ilike: (_c: string, pattern: string) => {
            asked.push(pattern);
            return { limit: async () => ({ data: rows }) };
          },
          eq: (_c: string, id: string) => ({ maybeSingle: async () => ({ data: rows.find((r) => r.id === id) ?? null }) }),
        }),
      }),
    } as never;
    expect(await findByAddress(db, "https://shop.test/legal/tos")).toEqual({ id: "a", slug: "shop-terms" });
    expect(asked[0]).toBe("%shop.test%");
    // Leaving the first out, the repeat leads back to it.
    expect(await findByAddress(db, "https://shop.test/legal/tos", "a")).toMatchObject({ id: "a", slug: "shop-terms" });
    expect(await findByAddress(db, "https://shop.test/legal/cookies")).toBeNull();
  });
});
