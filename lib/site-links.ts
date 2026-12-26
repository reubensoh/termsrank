import { legalLink, same, siteLinks } from "./find-legal";
import { openPage } from "./fetch-doc";
import { siteOf } from "./sites";

// Whether a site itself links to a page (the PO, 27 Dec 2026; the security audit, finding 2). A page anyone can post on
// a big site, such as a forum post, carries that site's name, but the site's own home page and legal pages never link to
// it. A member's link publishes on its own only when they do; otherwise it waits for a person. Plain fetches as our
// reader makes them: no AI, nothing spent. Anything that fails or refuses us says no, so the page waits.

// Legal pages linked from the home page that are opened too, such as apple.com/legal. Bounded, so a page cannot make us
// fetch without end.
export const HUBS = 3;

export async function siteLinksTo(url: string, open: typeof openPage = openPage): Promise<boolean> {
  const site = siteOf(url);
  if (!site) return false;
  try {
    const home = await open(`https://${site}/`);
    if (same(home.url.toString(), url)) return true;
    const links = siteLinks(home.html, home.url.toString());
    if (links.some((l) => same(l.url, url))) return true;
    const hubs = [...new Set(links.filter(legalLink).map((l) => l.url))].slice(0, HUBS);
    for (const hub of hubs) {
      try {
        const page = await open(hub);
        if (same(page.url.toString(), url)) return true;
        if (siteLinks(page.html, page.url.toString()).some((l) => same(l.url, url))) return true;
      } catch {
        // One hub failing says nothing about the others.
      }
    }
    return false;
  } catch {
    return false;
  }
}
