import type { SupabaseClient } from "@supabase/supabase-js";
import { LIVE_EMAIL } from "@/lib/copy";
import { isHidden, isSignedInOnly } from "@/lib/industries";
import { sendEmail, type Email } from "@/lib/send-email";
import { siteUrl } from "@/lib/site-url";

// The one email a person may ask for: a reading they added went live after a check or a hold. Readings that finish
// while they wait send none. Sent once per document, only to someone who ticked it in their account, and never naming
// a Gambling or Adult company or document (those link to the account page, whose address names nothing).

export type LiveDoc = {
  id: string;
  slug: string;
  company: string;
  doc_type: string;
  industry: string | null;
  status: string;
  awaiting_check: boolean;
  created_by: string | null;
  live_emailed_at: string | null;
};
export const LIVE_DOC_COLUMNS = "id, slug, company, doc_type, industry, status, awaiting_check, created_by, live_emailed_at";

// On the site for everyone who may see its industry: read, not waiting, not held.
export const isLive = (d: Pick<LiveDoc, "status" | "awaiting_check" | "industry">) =>
  d.status === "done" && !d.awaiting_check && !isHidden(d.industry);

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const kindOf = (t: string) => (t === "privacy" ? "privacy policy" : "terms of service");

export function liveEmail(doc: Pick<LiveDoc, "slug" | "company" | "doc_type" | "industry">, to: string, stopToken: string, site = siteUrl()): Email {
  const named = !isSignedInOnly(doc.industry) && doc.company.trim() !== "";
  const line = named ? LIVE_EMAIL.named(doc.company.trim(), kindOf(doc.doc_type)) : LIVE_EMAIL.unnamed;
  const link = named ? `${site}/d/${encodeURIComponent(doc.slug)}` : `${site}/account#added`;
  const button = named ? LIVE_EMAIL.seeReading : LIVE_EMAIL.seeAdded;
  const stop = `${site}/email/stop?t=${encodeURIComponent(stopToken)}`;
  const sans = "font-family:Helvetica,Arial,sans-serif;";
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(LIVE_EMAIL.subject)}</title></head>
<body style="margin:0;padding:0;background:#F7F6F2;color:#1D2738;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F7F6F2;">${escape(LIVE_EMAIL.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F7F6F2;"><tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;color:#1D2738;">TermsRank</td></tr>
<tr><td style="border-top:2px solid #1D2738;padding:28px 0 32px;">
<h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.15;font-weight:bold;color:#1D2738;">${escape(LIVE_EMAIL.title)}</h1>
<p style="margin:0 0 28px;${sans}font-size:17px;line-height:1.5;color:#1D2738;">${escape(line)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#1D2738;">
<a href="${escape(link)}" style="display:inline-block;padding:14px 26px;${sans}font-size:17px;font-weight:bold;color:#F7F6F2;text-decoration:none;">${escape(button)}</a>
</td></tr></table>
</td></tr>
<tr><td style="border-top:1px solid #D8D4CA;padding:8px 0 0;">
<p style="margin:12px 0 0;${sans}font-size:14px;line-height:1.5;color:#3E4859;">${escape(LIVE_EMAIL.why)} <a href="${escape(stop)}" style="color:#3E4859;">${escape(LIVE_EMAIL.stop)}</a></p>
</td></tr>
</table></td></tr></table>
</body>
</html>`;
  const text = [LIVE_EMAIL.title, "", line, "", `${button}: ${link}`, "", LIVE_EMAIL.why, `${LIVE_EMAIL.stop}: ${stop}`].join("\n");
  return {
    to,
    subject: LIVE_EMAIL.subject,
    html,
    text,
    // Lets mail apps offer their own one-click stop button.
    headers: { "List-Unsubscribe": `<${site}/email/stop/one-click?t=${encodeURIComponent(stopToken)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

// Call after an admin action that may have put a reading live. Sends at most one email for the document, ever, and
// only if it is live now and its adder asked. Never throws: the admin's action has already happened.
export async function noticeIfLive(db: SupabaseClient, id: string): Promise<void> {
  try {
    const { data: doc } = await db.from("documents").select(LIVE_DOC_COLUMNS).eq("id", id).maybeSingle<LiveDoc>();
    if (!doc || !doc.created_by || doc.live_emailed_at || !isLive(doc)) return;
    const { data: asked } = await db.from("reading_emails").select("stop_token").eq("user_id", doc.created_by).maybeSingle<{ stop_token: string }>();
    if (!asked) return;
    const { data: user } = await db.auth.admin.getUserById(doc.created_by);
    const to = user?.user?.email;
    if (!to) return;
    // Claim the document first, so two actions at once send one email.
    const at = new Date().toISOString();
    const { data: claimed } = await db.from("documents").update({ live_emailed_at: at }).eq("id", id).is("live_emailed_at", null).select("id");
    if (!claimed?.length) return;
    const sent = await sendEmail(liveEmail(doc, to, asked.stop_token));
    // Not sent: let a later release try again.
    if (!sent) await db.from("documents").update({ live_emailed_at: null }).eq("id", id).eq("live_emailed_at", at);
  } catch {
    console.error("live email skipped");
  }
}
