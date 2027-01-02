import type { Metadata } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { ACCOUNT_PAGE, ADMIN_NAV, BUSY, DESCRIPTION, LEGAL_LINKS, MADE_BY, MAKER, MISSION_NAV, SITE, TAB_TITLE } from "@/lib/copy";
import { legalReady } from "@/lib/legal";
import { myReading } from "@/lib/my-reading";
import { needsYouCount } from "@/lib/needs-you";
import { OPEN_GRAPH } from "@/lib/share";
import { siteUrl } from "@/lib/site-url";
import { getViewer } from "@/lib/supabase/server";
import { LogoMark } from "./_ui/logo-mark";
import { NavLink } from "./_ui/nav-link";
import { Menu } from "./_ui/menu";
import { PendingButton } from "./_ui/pending-button";
import { ReadingBox } from "./_ui/reading-box";
import { signOut } from "./sign-in/actions";
import "./globals.css";

const sans = Public_Sans({ subsets: ["latin"], variable: "--sans" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--serif" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: TAB_TITLE, template: `%s · ${SITE}` },
  description: DESCRIPTION,
  openGraph: OPEN_GRAPH,
  twitter: { card: "summary_large_image" },
  // The feed and the JSON list of readings, for readers and programs (the PO, 2 Jan 2027).
  alternates: { types: { "application/rss+xml": "/feed.xml", "application/json": "/readings.json" } },
  // Proves to Naver Search Advisor that we own the site, so we can send it our sitemap (the PO, 29 Dec 2026).
  // Google, Bing and Yandex use DNS records instead. Keep this tag: Naver checks it again from time to time.
  verification: { other: { "naver-site-verification": "1377161c8fd79b6ffeb125a0f1f7fe259f4c36c0" } },
};

export default async function Layout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  // Admins see how many documents need them beside Admin (the PO, 29 Dec 2026). Nobody else is asked.
  // A member's own reading, in the corner of every other page while it runs (the PO, 29 Dec 2026). Signed in only.
  const [waiting, box] = await Promise.all([
    viewer?.isAdmin ? needsYouCount() : null,
    viewer ? myReading(viewer.id) : null,
  ]);
  return (
    <html lang="en-GB" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <header className="mast">
          <div className="wrap">
            <Link href="/" className="brand">
              <LogoMark size={30} />
              <span>TermsRank</span>
            </Link>
            <Menu>
              <NavLink href="/mission">{MISSION_NAV}</NavLink>
              <NavLink href="/method">How we score</NavLink>
              {viewer?.isAdmin && (
                <NavLink href="/admin" aria-label={waiting ? ADMIN_NAV.label(waiting) : undefined}>
                  {waiting ? ADMIN_NAV.count(waiting) : ADMIN_NAV.link}
                </NavLink>
              )}
              {viewer ? (
                <>
                  <NavLink href="/account" className="who-am-i" title={viewer.email}>
                    {ACCOUNT_PAGE.nav}
                  </NavLink>
                  <form action={signOut}>
                    <PendingButton className="link" label="Sign out" busy={BUSY.signOut} />
                  </form>
                </>
              ) : (
                <NavLink href="/sign-in">Sign in</NavLink>
              )}
            </Menu>
          </div>
        </header>
        <main className="wrap">{children}</main>
        {viewer && <ReadingBox initial={box} />}
        <footer>
          <div className="wrap">
            <span className="made">
              {MADE_BY.split(MAKER.name)[0]}
              <a href={MAKER.url} target="_blank" rel="noopener">
                {MAKER.name}
              </a>
              {MADE_BY.split(MAKER.name)[1]}
            </span>
            {legalReady() && (
              <nav aria-label="Legal">
                <Link href="/privacy">{LEGAL_LINKS.privacy}</Link>
                <Link href="/terms">{LEGAL_LINKS.terms}</Link>
              </nav>
            )}
          </div>
        </footer>
      </body>
    </html>
  );
}
