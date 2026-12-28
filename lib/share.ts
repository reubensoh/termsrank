import { SHARE_TITLE, shareDescription, shareText, SITE } from "./copy";
import { isUpcoming } from "./dates";
import { isHidden, isSignedInOnly } from "./industries";
import { isMain, score, VALUE, type DocType, type Label } from "./questions";
import { siteUrl } from "./site-url";

export const CARD = { width: 1200, height: 630 };

// What a link preview shows for any page: the site's name and its card. The home page adds its own headline.
// "v" names the picture: a changed picture gets a new address, so apps that keep old previews fetch it fresh.
export const SITE_CARD = "/card?v=3";
export const OPEN_GRAPH = { siteName: SITE, type: "website" as const, locale: "en_GB", images: [{ url: SITE_CARD, ...CARD, alt: SHARE_TITLE }] };

type Doc = {
  slug: string;
  company: string;
  title: string | null;
  status: string;
  industry: string | null;
  awaiting_check: boolean;
  doc_type: string | null;
  read_at: string | null;
  effective_on: string | null;
  checked_at?: string | null;
  kind?: string | null;
  points: { n: number; label: string }[];
};
export const CARD_COLUMNS = "id, slug, company, title, status, industry, awaiting_check, doc_type, service_kind, read_at, effective_on, checked_at, kind, points(n, label)";

// What a shared link may show of a document. Nothing for one that is hidden, shown to signed-in people only,
// waiting for an admin, or not read: those links get the site's own card.
export function shareOf(doc: Doc | null) {
  if (!doc || doc.status !== "done" || doc.awaiting_check || isHidden(doc.industry) || isSignedInOnly(doc.industry) || !doc.read_at) return null;
  const s = score(doc.doc_type as DocType, doc.points as { n: number; label: Label }[], VALUE, isMain(doc));
  // A document that is not main and not ranked has no number to share (28 Dec 2026): the site's own card instead.
  if (!isMain(doc) && !s.ranked) return null;
  const value = s.value.toFixed(1);
  const name = `${doc.company} ${doc.title ?? ""}`.trim();
  const url = `${siteUrl()}/d/${doc.slug}`;
  // The score, the day and a person's check are in the card's address, so a changed score or check is a new picture.
  const card = `${url}/card?v=${value}-${doc.read_at.slice(0, 10)}${doc.checked_at ? `-c${doc.checked_at.slice(0, 10)}` : ""}`;
  const text = shareText(name, value);
  return {
    value,
    name,
    url,
    card,
    description: shareDescription(value),
    upcoming: isUpcoming(doc),
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url })}`,
    x: `https://x.com/intent/post?${new URLSearchParams({ text, url })}`,
  };
}
