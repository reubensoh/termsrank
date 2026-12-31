// Sites whose documents we do not read for now, from the page or from pasted text. No real site is left out today:
// Telegram is read like any other site from 1 Jan 2027 (the PO). "left-out.test" is a reserved name that never
// resolves, kept so the guard stays tested for a future site.
const HOSTS = ["left-out.test"];
const pattern = new RegExp(`(^|\\.)(${HOSTS.map((h) => h.replace(/\./g, "\\.")).join("|")})$`, "i");
export const leftOut = (url: string) => pattern.test(new URL(url).hostname.replace(/\.$/, ""));
