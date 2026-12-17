// Dates a document says it takes effect. Stored as YYYY-MM-DD.
export const todayUtc = () => new Date().toISOString().slice(0, 10);

// A real calendar date in that form, or nothing.
export function isoDate(value: string | null | undefined) {
  const s = (value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}

// Not in force yet. From its own date onwards a document counts like any other.
export const isUpcoming = (d: { effective_on?: string | null }, today = todayUtc()) => !!d.effective_on && d.effective_on > today;

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// A document's own date in our form: "Effective: May 30, 2025" and "30th May 2025" both give "30 May 2025". Words we
// cannot read as exactly one date stay as the document wrote them, since 02.03.2026 could be either month.
export function tidyDate(own: string) {
  const month = `(${MONTHS.join("|")})`;
  const found = [...own.matchAll(new RegExp(`\\b${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})\\b|\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${month}\\s*,?\\s*(\\d{4})\\b`, "gi"))];
  if (found.length !== 1) return own;
  const [, m1, d1, y1, d2, m2, y2] = found[0];
  const iso = isoDate(`${y1 ?? y2}-${String(MONTHS.indexOf((m1 ?? m2).toLowerCase()) + 1).padStart(2, "0")}-${(d1 ?? d2).padStart(2, "0")}`);
  return iso ? longDate(iso) : own;
}

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
