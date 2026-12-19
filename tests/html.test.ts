import type { IncomingMessage } from "node:http";
import { PassThrough } from "node:stream";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { cleanText, htmlToText, metaReserved, titleOf } from "@/lib/html";
import { readBody } from "@/lib/net-get";

// Made up pages only.
describe("a page's text", () => {
  it("keeps the words, headings and lists, and drops scripts, menus and comments", () => {
    const page = `<title>Shop &amp; Co</title><NAV>Menu</NAV><!-- note --><h2 class="a">1. Terms</h2><p>You&nbsp;agree&#33;</p><ul><li id=x>One</li><li>Two<br>more</li></ul><script>var a = "<p>no</p>";</script>`;
    expect(htmlToText(page.replace(/<title>.*<\/title>/, ""))).toBe("## 1. Terms\nYou agree!\n\n- One\n\n- Two\nmore");
    expect(titleOf(page)).toBe("Shop & Co");
  });

  it("never stalls, whatever is left open", () => {
    const started = performance.now();
    for (const piece of ["<!--", "<script ", "<", "<li", "<h1", "<title", "<meta ", "<br ", "<meta name=", "&#", "<nav></na"]) {
      const page = piece.repeat(Math.ceil(1_000_000 / piece.length));
      htmlToText(page);
      titleOf(page);
      metaReserved(page);
    }
    expect(performance.now() - started).toBeLessThan(6000);
  }, 20_000);

  it("holds only characters the database can store", () => {
    expect(htmlToText("<p>a&#0;b&#xD800;c&#99999999;d\u0000e</p>")).toBe("a b�c de");
    expect(cleanText("a\u0000b\uD800c😀")).toBe("ab�c😀");
  });
});

describe("the page's own reservation", () => {
  it.each([
    `<meta name="tdm-reservation" content="1">`,
    `<meta content="1" name="tdm-reservation">`,
    `<META CONTENT='1' NAME='TDM-Reservation' />`,
    `<meta name=tdm-reservation content=1>`,
    `<meta name=tdm-reservation content=1/>`,
  ])("is obeyed as %s", (tag) => expect(metaReserved(`<head>${tag}</head>`)).toBe(true));

  it.each([`<meta name="tdm-reservation" content="0">`, `<meta name="tdm-policy" content="1">`, `<meta name="tdm-reservation"><meta content="1">`])("is not read into %s", (tag) =>
    expect(metaReserved(tag)).toBe(false),
  );
});

describe("a download", () => {
  const answer = (body: Buffer, encoding?: string) => {
    const res = new PassThrough() as unknown as PassThrough & IncomingMessage;
    res.headers = encoding ? { "content-encoding": encoding } : {};
    res.complete = true;
    res.end(body);
    return res;
  };
  it("is unpacked whole when it is small", async () => {
    expect(await readBody(answer(gzipSync("made up terms"), "gzip"), 1000)).toBe("made up terms");
    expect(await readBody(answer(Buffer.from("made up terms")), 1000)).toBe("made up terms");
  });
  it("stops unpacking at the limit", async () => {
    const res = answer(brotliCompressSync(Buffer.alloc(50_000_000, "a")), "br");
    const before = process.memoryUsage().arrayBuffers;
    expect(await readBody(res, 10_000)).toHaveLength(10_000);
    await new Promise((r) => setTimeout(r, 50));
    expect(res.destroyed).toBe(true);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(20_000_000);
  });
  it("fails when the answer is cut short", async () => {
    const res = new PassThrough() as unknown as PassThrough & IncomingMessage;
    res.headers = {};
    res.complete = false;
    const got = readBody(res, 1000);
    res.write("half");
    res.destroy();
    await expect(got).rejects.toThrow();
  });
});
