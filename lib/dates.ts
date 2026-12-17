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

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
