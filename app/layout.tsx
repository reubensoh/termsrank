import type { Metadata } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { BANNER, BUSY, DESCRIPTION, HOME_HEADLINE, LEGAL_LINKS, MADE_BY, MAKER, SITE, TAB_TITLE } from "@/lib/copy";
import { legalReady } from "@/lib/legal";
import { CARD } from "@/lib/share";
import { siteUrl } from "@/lib/site-url";
import { getViewer } from "@/lib/supabase/server";
import { LogoMark } from "./_ui/logo-mark";
import { NavLink } from "./_ui/nav-link";
import { PendingButton } from "./_ui/pending-button";
import { signOut } from "./sign-in/actions";
import "./globals.css";

const sans = Public_Sans({ subsets: ["latin"], variable: "--sans" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--serif" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: TAB_TITLE, template: `%s · ${SITE}` },
  description: DESCRIPTION,
  robots: { index: false },
  openGraph: { siteName: SITE, type: "website", locale: "en_GB", images: [{ url: "/card", ...CARD, alt: `${SITE}: ${HOME_HEADLINE}` }] },
  twitter: { card: "summary_large_image" },
};

export default async function Layout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  return (
    <html lang="en-GB" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <div className="banner">{BANNER}</div>
        <header className="mast">
          <div className="wrap">
            <Link href="/" className="brand">
              <LogoMark size={30} />
              <span>TermsRank</span>
            </Link>
            <nav>
              <NavLink href="/method">How we score</NavLink>
              {viewer?.isAdmin && <NavLink href="/admin">Admin</NavLink>}
              {viewer ? (
                <>
                  <NavLink href="/account" className="who-am-i" title={viewer.email}>
                    {viewer.email.split("@")[0]}
                  </NavLink>
                  <form action={signOut}>
                    <PendingButton className="link" label="Sign out" busy={BUSY.signOut} />
                  </form>
                </>
              ) : (
                <NavLink href="/sign-in">Sign in</NavLink>
              )}
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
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
