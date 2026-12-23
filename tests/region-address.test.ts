import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addressPlaces, flagsOf, placeCounts, regionFromAddress, regionsFromAddresses } from "@/lib/region-address";
import { RegionFlags } from "@/app/_ui/region-flags";

// Made up texts and .test addresses only.
const written = (place: string, times: number, others = "") =>
  `These terms are made under the laws of ${place}. ${Array.from({ length: times - 1 }, () => `Fares are charged in ${place}.`).join(" ")} ${others}`;

describe("the country an address names (23 Dec 2026)", () => {
  it("reads a two letter path part, a language and country pair, a country domain and parameters", () => {
    expect(addressPlaces("https://www.ride.test/sg/terms-policies/transport/")).toEqual(["Singapore"]);
    expect(addressPlaces("https://www.ride.test/my/terms/")).toEqual(["Malaysia"]);
    expect(addressPlaces("https://www.shop.test/en-gb/privacy")).toEqual(["United Kingdom"]);
    expect(addressPlaces("https://shop.com.sg/terms")).toEqual(["Singapore"]);
    expect(addressPlaces("https://shop.test/terms?country=ph")).toEqual(["Philippines"]);
    expect(addressPlaces("https://shop.test/terms")).toEqual([]);
    expect(addressPlaces("not an address")).toEqual([]);
  });

  it("names two countries when the address does", () => {
    expect(addressPlaces("https://shop.com.sg/my/terms")).toEqual(["Singapore", "Malaysia"]);
  });
});

describe("a region from the address and the text together (23 Dec 2026)", () => {
  it("counts each place, short forms in capitals only", () => {
    expect(placeCounts("The US and the U.S. and the United States. Let us go. Singapore.")).toEqual({ "United States": 3, Singapore: 1 });
  });

  it("tags terms under /sg/ that are written around Singapore", () => {
    expect(regionFromAddress("https://www.ride.test/sg/terms/", written("Singapore", 5))).toBe("Singapore");
  });

  it("tags /my/ too, though my is often a word, when the text agrees", () => {
    expect(regionFromAddress("https://www.ride.test/my/terms/", written("Malaysia", 4))).toBe("Malaysia");
    expect(regionFromAddress("https://www.ride.test/my/account/terms", "Terms for everyone. No place is named.")).toBeNull();
  });

  it("leaves it empty when the text names the country too rarely", () => {
    expect(regionFromAddress("https://www.ride.test/sg/terms/", written("Singapore", 2))).toBeNull();
  });

  it("leaves it empty when the text is about many places", () => {
    const many = written("Singapore", 4, "Japan. Japan. Australia. Australia. Canada. Canada.");
    expect(regionFromAddress("https://www.ride.test/sg/terms/", many)).toBeNull();
  });

  it("leaves it empty when the text is written around another country", () => {
    expect(regionFromAddress("https://www.ride.test/sg/terms/", written("Malaysia", 6))).toBeNull();
  });

  it("leaves it empty when the address names no country, or two", () => {
    expect(regionFromAddress("https://www.ride.test/terms/", written("Singapore", 6))).toBeNull();
    expect(regionFromAddress("https://ride.com.sg/my/terms/", written("Singapore", 6))).toBeNull();
  });
});

describe("the nightly region check (23 Dec 2026)", () => {
  const db = (docs: { id: string; url: string; region_by: string | null }[], texts: Record<string, string>) => {
    const updates: { id: unknown; value: Record<string, unknown> }[] = [];
    const read: string[] = [];
    const client = {
      from: (table: string) => ({
        select: () => {
          if (table === "documents") {
            const q = { eq: () => q, is: async () => ({ data: docs, error: null }) };
            return q;
          }
          let id = "";
          const q = { eq: (_k: string, v: string) => ((id = v), q), maybeSingle: async () => (read.push(id), { data: texts[id] ? { body: texts[id] } : null }) };
          return q;
        },
        update: (value: Record<string, unknown>) => {
          let id: unknown;
          const q = { eq: (_k: string, v: unknown) => ((id = v), q), is: () => q, or: async () => (updates.push({ id, value }), { error: null }) };
          return q;
        },
      }),
    };
    return { client, updates, read };
  };

  it("sets the region where the address and our text agree, and reads only addresses that name a country", async () => {
    const t = db(
      [
        { id: "sg", url: "https://www.ride.test/sg/terms/", region_by: null },
        { id: "plain", url: "https://www.ride.test/terms/", region_by: null },
        { id: "few", url: "https://www.ride.test/sg/privacy/", region_by: null },
        { id: "person", url: "https://www.ride.test/sg/rules/", region_by: "person" },
      ],
      { sg: written("Singapore", 5), few: written("Singapore", 1), person: written("Singapore", 5) },
    );
    expect(await regionsFromAddresses(t.client as never)).toBe(1);
    expect(t.read).toEqual(["sg", "few"]);
    expect(t.updates).toEqual([{ id: "sg", value: { applies_to: "Singapore", region_by: "reader", region_quote: null, region_flag: null, region_suggested: null } }]);
  });
});

describe("flags (23 Dec 2026)", () => {
  it("gives each place its flag and short code, the United Kingdom as UK", () => {
    expect(flagsOf("Singapore")).toEqual([{ name: "Singapore", code: "SG", flag: "🇸🇬" }]);
    expect(flagsOf("United Kingdom, Ireland").map((f) => `${f.flag} ${f.code}`)).toEqual(["🇬🇧 UK", "🇮🇪 IE"]);
    expect(flagsOf("the United States").map((f) => f.code)).toEqual(["US"]);
    expect(flagsOf("European Union").map((f) => f.flag)).toEqual(["🇪🇺"]);
  });

  it("gives no flag to a place it does not know, and nothing for no region", () => {
    expect(flagsOf("Macau")).toEqual([]);
    expect(flagsOf(null)).toEqual([]);
    expect(renderToStaticMarkup(createElement(RegionFlags, { flags: [] }))).toBe("");
  });

  it("is hidden from screen readers, as the words beside it say the place", () => {
    const html = renderToStaticMarkup(createElement(RegionFlags, { flags: flagsOf("Singapore") }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("🇸🇬");
    expect(html).toContain("SG");
  });
});
