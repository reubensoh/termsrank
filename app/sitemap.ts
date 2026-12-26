import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { leagueFrom, queryLeague } from "@/lib/league";
import { siteUrl } from "@/lib/site-url";
import { publicClient } from "@/lib/supabase/server";

// The pages search engines are told about (the PO, 26 Dec 2026): the public pages, and every document a signed-out
// visitor sees in the tables, as they see it. Never Gambling or Adult, never a held, unfinished or replaced document,
// whoever asks for the file.
export const PUBLIC_PAGES = ["/", "/method", "/mission", "/not-read", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Made when asked, never at build time: a build has no database to ask, and a new reading joins the list at once.
  await connection();
  const base = siteUrl();
  const { data } = await queryLeague(publicClient());
  const { docs, upcoming } = leagueFrom(data ?? [], false);
  return [
    ...PUBLIC_PAGES.map((p) => ({ url: `${base}${p === "/" ? "" : p}` })),
    ...[...docs, ...upcoming].map((d) => ({ url: `${base}/d/${d.slug}`, lastModified: d.read_at ?? undefined })),
  ];
}
