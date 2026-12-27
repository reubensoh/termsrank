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
