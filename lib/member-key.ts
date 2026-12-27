import { createHmac } from "node:crypto";

// Free readings are counted against a keyed scramble of the email, kept on each link a member adds, so deleting an
// account and signing up again does not reset them (the PO, 27 Dec 2026; the security audit, finding 1). The key is a
// server secret the database never sees, so the scramble cannot be turned back into an email by reading the table.

const GMAIL = new Set(["gmail.com", "googlemail.com"]);

// One person, one form: lower case, no plus tag, and for Gmail no dots and one domain.
export function normaliseEmail(email: string) {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at).split("+")[0];
  let domain = e.slice(at + 1);
  if (GMAIL.has(domain)) {
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  }
  return local ? `${local}@${domain}` : e;
}

// Null when the secret is missing or short. The callers then refuse a member's link rather than count it loosely.
export function memberKey(email: string, secret = process.env.MEMBER_KEY_SECRET) {
  if (!secret || secret.length < 32 || !email?.includes("@")) return null;
  return createHmac("sha256", secret).update(normaliseEmail(email)).digest("hex");
}
