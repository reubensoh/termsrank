import { checkLine, DESCRIPTION, SITE, shareText } from "./copy";
import { longDate } from "./dates";
import { docName, leagueFrom, queryLeague } from "./league";
import { isMain } from "./questions";
import { siteUrl } from "./site-url";
import { publicClient } from "./supabase/server";

// Every reading a signed-out visitor sees in the tables, for the feed and the JSON list (the PO, 2 Jan 2027): the
// same set as the sitemap. Never Gambling, Adult, held, unfinished, waiting or replaced, whoever asks.
export async function publicList() {
  const db = publicClient();
  const { data } = await queryLeague(db);
  const { docs, upcoming } = leagueFrom(data ?? [], false);
  const all = [...docs, ...upcoming];
  // The check date is not in the tables' columns, so it is read for these documents alone.
  const { data: checks } = all.length ? await db.from("documents").select("id, checked_at").in("id", all.map((d) => d.id)) : { data: [] };
  const checkedOf = new Map((checks ?? []).map((c) => [c.id as string, (c.checked_at as string | null) ?? null]));
  const base = siteUrl();
  const day = (at: string | null | undefined) => (at ? at.slice(0, 10) : null);
  return all
    .map((d) => ({
      company: d.company as string,
      document: docName(d),
      page: `${base}/d/${d.slug}`,
      json: `${base}/d/${d.slug}/reading.json`,
      source: d.url as string,
      read_at: d.read_at as string,
      read_on: day(d.read_at),
      starts_on: upcoming.includes(d) ? day(d.effective_on) : null,
      checked_on: day(checkedOf.get(d.id)),
      // A document that is not main and not ranked has no score, as on its page.
      score: !isMain(d) && !d.score.ranked ? null : Number(d.score.value.toFixed(1)),
    }))
    .sort((a, b) => b.read_at.localeCompare(a.read_at));
}

export type ListItem = Awaited<ReturnType<typeof publicList>>[number];

// The JSON list: each reading's name, addresses, dates and score.
export const listJson = (items: ListItem[]) => ({
  site: SITE,
  method: `${siteUrl()}/method`,
  readings: items.map((d) => ({ company: d.company, document: d.document, page: d.page, json: d.json, source: d.source, read_on: d.read_on, starts_on: d.starts_on, checked_on: d.checked_on, score: d.score })),
});

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The RSS feed: the newest readings first. Each reading again is a new item, as its date is in its id.
export const FEED_SIZE = 50;
export function feedXml(items: ListItem[]) {
  const base = siteUrl();
  const entries = items.slice(0, FEED_SIZE).map((d) => {
    const name = `${d.company} ${d.document}`;
    const check = d.checked_on ? checkLine(longDate(d.checked_on)) : null;
    const text = [d.score === null ? null : shareText(name, d.score.toFixed(1)), check].filter(Boolean).join(" ");
    return [
      "<item>",
      `<title>${esc(name)}</title>`,
      `<link>${esc(d.page)}</link>`,
      `<guid isPermaLink="false">${esc(`${d.page}#read-${d.read_on}`)}</guid>`,
      `<pubDate>${new Date(d.read_at).toUTCString()}</pubDate>`,
      text ? `<description>${esc(text)}</description>` : "",
      "</item>",
    ].join("");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    `<title>${esc(SITE)}</title>`,
    `<link>${esc(base)}</link>`,
    `<description>${esc(DESCRIPTION)}</description>`,
    "<language>en-gb</language>",
    `<atom:link href="${esc(`${base}/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
    ...entries,
    "</channel>",
    "</rss>",
  ].join("\n");
}
