// Government documents go up on their own (the PO, 28 Dec 2026), but only from a government web address. A page
// that merely reads as official, from anywhere else, waits for a person: that stops a lookalike of a tax office or
// an agency being listed as one. The host's true ending is tested, so "gov-sg.com" never passes. The list grows by
// hand, and the method page says this is how a document gets there, so the rule stays exactly this.
export const GOVERNMENT_SUFFIXES = [
  "gov",
  "mil",
  "gov.sg",
  "gov.uk",
  "gov.au",
  "govt.nz",
  "gc.ca",
  "gouv.fr",
  "bund.de",
  "gov.ie",
  "gov.in",
  "go.jp",
  "gov.hk",
  "gov.my",
  "go.id",
  "gov.ph",
  "go.th",
  "gov.za",
  "europa.eu",
] as const;

export function isGovernmentAddress(address: string): boolean {
  let host: string;
  try {
    host = new URL(address).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return false;
  }
  return GOVERNMENT_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}
