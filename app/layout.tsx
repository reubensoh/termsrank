import type { Metadata } from "next";
import Link from "next/link";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { BANNER, DESCRIPTION, MADE_BY, SITE, TAB_TITLE } from "@/lib/copy";
import { getViewer } from "@/lib/supabase/server";
import { LogoMark } from "./_ui/logo-mark";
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
              <LogoMark />
              <span>TermsRank</span>
            </Link>
            <nav>
              <Link href="/method">How we score</Link>
              {viewer?.isAdmin && <Link href="/admin">Admin</Link>}
              {viewer ? (
                <>
                  <Link href="/account" className="who-am-i" title={viewer.email}>
                    {viewer.email.split("@")[0]}
                  </Link>
                  <form action={signOut}>
                    <button className="link">Sign out</button>
                  </form>
                </>
              ) : (
                <Link href="/sign-in">Sign in</Link>
              )}
            </nav>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer>
          <div className="wrap">
            <span>{MADE_BY}</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
