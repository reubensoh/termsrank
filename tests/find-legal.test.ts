import { describe, expect, it } from "vitest";
import { homePageLinks, legalLinks, looksLegal } from "@/lib/find-legal";

// Made up pages on made up .test sites. Nothing is fetched.
const filler = "Welcome to our made up shop. We sell made up things to made up people. ".repeat(20);
const home = (links: string) => `<html><title>Shop Test, things for everyone</title><body><p>${filler}</p><footer>${links}</footer></body></html>`;
const legalText = "You agree to these terms. Our liability is limited. These terms are governed by the laws of nowhere. ".repeat(6);

describe("a page that reads as terms or a privacy policy (22 Dec 2026)", () => {
  it("is known by its address, its title, or its legal words", () => {
    expect(looksLegal("https://shop.test/terms", "Shop", filler)).toBe(true);
    expect(looksLegal("https://shop.test/help/123", "Privacy Policy | Shop", filler)).toBe(true);
    expect(looksLegal("https://shop.test/help/123", "Shop", legalText)).toBe(true);
  });

  it("is not a home page", () => {
    expect(looksLegal("https://shop.test/", "Shop Test, things for everyone", filler)).toBe(false);
  });
});

describe("a home page's legal links (22 Dec 2026)", () => {
  it("finds the main terms and privacy policy in its footer, without the part after #", () => {
    const html = home(`<a href="/terms">Terms of Service</a> <a href="/privacy#other">Privacy Policy</a> <a href="/sms-terms">SMS Terms</a> <a href="/cookies">Cookie Policy</a>`);
    expect(legalLinks(html, "https://shop.test/")).toEqual({ terms: "https://shop.test/terms", privacy: "https://shop.test/privacy" });
  });

  it("never takes a link to another site, or one without https", () => {
    const html = home(`<a href="https://other.test/terms">Terms</a> <a href="http://shop.test/privacy">Privacy</a>`);
    expect(legalLinks(html, "https://shop.test/")).toEqual({ terms: null, privacy: null });
  });

  it("takes a link on the same site under another name", () => {
    const html = home(`<a href="https://legal.shop.test/terms-of-use.html">Terms of Use</a>`);
    expect(legalLinks(html, "https://www.shop.test/").terms).toBe("https://legal.shop.test/terms-of-use.html");
  });

  it("prefers a link whose words name it, then the one linked most", () => {
    const html = home(`<a href="/legal/a">Terms</a> <a href="/terms">Read more</a> <a href="/legal/b">Terms</a> <a href="/legal/b">Terms</a>`);
    expect(legalLinks(html, "https://shop.test/").terms).toBe("https://shop.test/legal/b");
  });

  it("gives a home page's links, says none when it has none, and nothing for a legal page", () => {
    expect(homePageLinks("https://shop.test/", "Shop", filler, home(`<a href="/privacy">Privacy</a>`))).toEqual({ terms: null, privacy: "https://shop.test/privacy" });
    expect(homePageLinks("https://shop.test/", "Shop", filler, home(""))).toBe("none");
    expect(homePageLinks("https://shop.test/terms", "Terms", legalText, home(`<a href="/privacy">Privacy</a>`))).toBeNull();
  });

  it("never sends a page to itself", () => {
    expect(homePageLinks("https://shop.test/start", "Shop", filler, home(`<a href="/start">Terms</a>`))).toBe("none");
  });

  it("reads a page with an anchor that never closes without stalling", () => {
    const html = `<a href="/terms">${"x".repeat(200_000)}`;
    const start = Date.now();
    expect(legalLinks(html, "https://shop.test/").terms).toBeNull();
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
