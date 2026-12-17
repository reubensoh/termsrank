import type { Metadata } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { BANNER, DESCRIPTION, LEGAL_LINKS, MADE_BY, MAKER, SITE, TAB_TITLE } from "@/lib/copy";
import { legalShown } from "@/lib/legal";
import { getViewer } from "@/lib/supabase/server";
import { LogoMark } from "./_ui/logo-mark";
import { NavLink } from "./_ui/nav-link";
import { signOut } from "./sign-in/actions";
import "./globals.css";

const sans = Public_Sans({ subsets: ["latin"], variable: "--sans" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--serif" });

export const metadata: Metadata = {
  title: { default: TAB_TITLE, template: `%s · ${SITE}` },
  description: DESCRIPTION,
  robots: { index: false },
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
                    <button className="link">Sign out</button>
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
              <a href={MAKER.url}>{MAKER.name}</a>
              {MADE_BY.split(MAKER.name)[1]}
            </span>
            {legalShown() && (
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
