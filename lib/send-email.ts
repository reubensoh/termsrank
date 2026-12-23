// Sends one email through Resend, from the server only. No open or click tracking is asked for. Without a key (tests,
// previews) nothing is sent. A failure is returned, never thrown: an email must not stop the action that caused it.
export type Email = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

export const FROM = "TermsRank <support@termsrank.com>";

export async function sendEmail(email: Email, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const key = env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [email.to], subject: email.subject, html: email.html, text: email.text, headers: email.headers }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("email not sent", res.status);
    return res.ok;
  } catch {
    console.error("email not sent");
    return false;
  }
}
