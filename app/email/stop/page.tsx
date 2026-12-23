import Link from "next/link";
import { STOP_EMAILS } from "@/lib/copy";
import { tokenWorks } from "@/lib/stop-emails";
import { serverClient } from "@/lib/supabase/server";
import { stopEmails } from "./actions";

export const metadata = { title: STOP_EMAILS.heading, robots: { index: false, follow: false } };

// Opened from the stop link in an email. Opening it changes nothing: mail scanners open links. The button does it.
export default async function Page({ searchParams }: PageProps<"/email/stop">) {
  const { t, done } = await searchParams;
  const works = done !== "1" && (await tokenWorks(serverClient(), t));
  const account = (line: string) => {
    const [before] = line.split("Your account");
    return (
      <p>
        {before}
        <Link href="/account#emails">Your account</Link>.
      </p>
    );
  };
  return (
    <div className="form">
      <h1>{STOP_EMAILS.heading}</h1>
      {done === "1" ? (
        account(STOP_EMAILS.done)
      ) : works ? (
        <form action={stopEmails}>
          <p>{STOP_EMAILS.line}</p>
          <input type="hidden" name="t" value={String(t)} />
          <div className="row">
            <button className="btn">{STOP_EMAILS.button}</button>
          </div>
        </form>
      ) : (
        account(STOP_EMAILS.unknown)
      )}
    </div>
  );
}
