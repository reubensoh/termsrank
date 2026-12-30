// A title without the company's name in front ("Shopco Terms of Service" is Shopco's "Terms of Service"). Only a whole
// name comes off, or the name and its possessive ("Shopco's Terms"): "Bigco AIs Terms of Service" keeps "AIs", as
// its company "Bigco AI" is not a whole word there (27 Dec 2026, a title once read "s Terms of Service").
export function dropCompany(company: string, title: string) {
  const name = company.trim();
  if (!name || !title.toLowerCase().startsWith(name.toLowerCase())) return title;
  const rest = title.slice(name.length);
  const m = rest.match(/^(?:['’]s)?(?=$|[\s:|-])/i);
  if (!m) return title;
  return rest.slice(m[0].length).replace(/^[\s:|-]+/, "") || title;
}

// Words that name a kind of document, never a company: they never come off on their own.
const DOC_WORDS = new Set(["terms", "term", "privacy", "policy", "services", "service", "user", "users", "legal", "general", "conditions", "agreement"]);

// A title as a list shows it, without any part of the company's name it repeats (the PO, 30 Dec 2026). The name comes
// off whole, or its last words: a reading named "Apple" kept "Media Services Terms and Conditions", which under the
// name "Apple Media Services" reads "Terms and Conditions". A single last word comes off only when it is 3 letters or
// more and not a word for a kind of document. Nothing comes off when nothing would be left.
export function withoutCompany(company: string | null | undefined, title: string) {
  const words = (company ?? "").trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const tail = words.slice(i);
    if (tail.length === 1 && i > 0 && (tail[0].length < 3 || DOC_WORDS.has(tail[0].toLowerCase()))) continue;
    const rest = dropCompany(tail.join(" "), title);
    if (rest !== title) return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return title;
}
