// The industries the reader may choose from. A fixed list, so the industry tables group cleanly.
export const INDUSTRIES = [
  "Developer tools",
  "AI tools",
  "Social media",
  "Messaging",
  "Design tools",
  "Cloud storage",
  "Productivity",
  "Security and privacy",
  "Shopping",
  "Finance",
  "Entertainment",
  "Gambling",
  "Other",
] as const;

// Set by a person only, never by the reader. Government: the reader never decides a document is a government's.
// Held: the reader thinks a public body wrote it, and a person has not sorted it yet.
export const PERSON_ONLY = ["Government", "Held"] as const;

// The public guard. A document in one of these never shows to the public, and never counts toward a place or a
// median. Gambling and Government are public (the PO, 14 Dec). Held waits for a person to choose its industry.
// The same name is in the database rule (supabase/migrations).
export const HIDDEN_INDUSTRIES = ["Held"] as const;

// What an admin may set by hand.
export const ADMIN_INDUSTRIES = [...INDUSTRIES, ...PERSON_ONLY] as const;

const hidden = new Set<string>(HIDDEN_INDUSTRIES.map((i) => i.toLowerCase()));
// Spaces of any kind are ignored, the same way the database rule ignores them.
export const isHidden = (industry: string | null | undefined) => hidden.has((industry ?? "").replace(/\s+/g, "").toLowerCase());

// Leaves out hidden documents. Run before any place or median is worked out.
export const showable = <T extends { industry: string | null }>(docs: T[]) => docs.filter((d) => !isHidden(d.industry));
