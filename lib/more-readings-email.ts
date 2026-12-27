import type { SupabaseClient } from "@supabase/supabase-js";
import { freeReadingsLeft } from "@/lib/allowance";
import { MORE_READINGS as M } from "@/lib/copy";
import { sendEmail, type Email } from "@/lib/send-email";
import { siteUrl } from "@/lib/site-url";

// The email sent when an admin raises a member's free readings (signed by the PO, 27 Dec 2026). Names no document,
// so never a Gambling or Adult one, and carries no offer or ask (a service email, so no stop link).

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function moreReadingsEmail(to: string, n: number, left: number, added: boolean, site = siteUrl()): Email {
  const link = `${site}/account#added`;
  const sans = "font-family:Helvetica,Arial,sans-serif;";
  const body = [M.given, ...(added ? [M.thanks] : []), M.now(n), M.left(left)];
  const p = (line: string, gap = 6) => `<p style="margin:0 0 ${gap}px;${sans}font-size:17px;line-height:1.5;color:#1D2738;">${escape(line)}</p>`;
  const rules = M.rules
    .map((r) => `<li style="margin:0 0 10px;${sans}font-size:16px;line-height:1.5;color:#1D2738;">${r.map(escape).join("<br>")}</li>`)
    .join("\n");
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(M.subject)}</title></head>
<body style="margin:0;padding:0;background:#F7F6F2;color:#1D2738;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F7F6F2;">${escape(M.preview(n))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F7F6F2;"><tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;color:#1D2738;">TermsRank</td></tr>
<tr><td style="border-top:2px solid #1D2738;padding:28px 0 32px;">
<h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.15;font-weight:bold;color:#1D2738;">${escape(M.heading)}</h1>
${body.map((l) => p(l)).join("\n")}
<h2 style="margin:26px 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:bold;color:#1D2738;">${escape(M.rulesHeading)}</h2>
<ol style="margin:0 0 26px;padding-left:22px;">
${rules}
</ol>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#1D2738;">
<a href="${escape(link)}" style="display:inline-block;padding:14px 26px;${sans}font-size:17px;font-weight:bold;color:#F7F6F2;text-decoration:none;">${escape(M.button)}</a>
</td></tr></table>
<div style="height:26px;"></div>
${M.closing.map((l) => p(l, 2)).join("\n")}
</td></tr>
<tr><td style="border-top:1px solid #D8D4CA;padding:8px 0 0;">
<p style="margin:12px 0 0;${sans}font-size:14px;line-height:1.5;color:#3E4859;">${escape(M.why)} ${escape(M.notYou)}</p>
</td></tr>
</table></td></tr></table>
</body>
</html>`;
  const text = [
    M.heading,
    "",
    ...body,
    "",
    M.rulesHeading,
    ...M.rules.map((r, i) => `${i + 1}. ${r.join(" ")}`),
    "",
    `${M.button}: ${link}`,
    "",
    ...M.closing,
    "",
    M.why,
    M.notYou,
  ].join("\n");
  return { to, subject: M.subject, html, text };
}

// The account behind an email, found by the server key. Few accounts yet, so a paged walk is enough.
export async function accountByEmail(db: SupabaseClient, email: string): Promise<{ id: string; email: string } | null> {
  const want = email.trim().toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((u) => u.email?.toLowerCase() === want);
    if (hit?.email) return { id: hit.id, email: hit.email };
    if (data.users.length < 1000) return null;
  }
  return null;
}

// Call after an admin sets a member's free readings. Sends only when the number went up. Never throws: the admin's
// change has already happened.
export async function noticeMoreReadings(db: SupabaseClient, account: { id: string; email: string }, before: number, after: number): Promise<boolean> {
  if (after <= before) return false;
  try {
    const [left, added] = await Promise.all([
      freeReadingsLeft(db, { id: account.id, isAdmin: false, email: account.email }),
      db.from("documents").select("id").eq("created_by", account.id).limit(1),
    ]);
    return await sendEmail(moreReadingsEmail(account.email, after, left ?? after, Boolean(added.data?.length)));
  } catch {
    console.error("more readings email skipped");
    return false;
  }
}
