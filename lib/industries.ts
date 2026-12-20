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
  // Signed by the PO with the merge, 20 Dec 2026: the name of this industry, a heading signed-in people see.
  "Adult",
  // Chosen by the PO, 21 Dec 2026, and signed with the merge: the names of these industries, headings people see.
  "Food and drink",
  "Travel and transport",
  "Games",
  "Education",
  "Health and fitness",
  "Vehicles",
  "Other",
] as const;

// Set by a person only, never by the reader. Government: the reader never decides a document is a government's.
// Held: the reader thinks a public body wrote it, and a person has not sorted it yet.
export const PERSON_ONLY = ["Government", "Held"] as const;

// The public guard. A document in one of these never shows to the public, and never counts toward a place or a
// median. Held waits for a person to choose its industry. The same name is in the database rule
// (supabase/migrations).
export const HIDDEN_INDUSTRIES = ["Held"] as const;

// Shown to signed-in people only (the PO, 20 Dec 2026; Adult added the same day). A signed-out visitor sees none of these in any table,
// search, page or share card, and they take no place in the tables that visitor sees. Never in an email.
// The same name is in the database rule.
export const SIGNED_IN_INDUSTRIES = ["Gambling", "Adult"] as const;

// What an admin may set by hand.
export const ADMIN_INDUSTRIES = [...INDUSTRIES, ...PERSON_ONLY] as const;

// Spaces of any kind are ignored, the same way the database rule ignores them.
const norm = (industry: string | null | undefined) => (industry ?? "").replace(/\s+/g, "").toLowerCase();
const hidden = new Set<string>(HIDDEN_INDUSTRIES.map(norm));
const signedInOnly = new Set<string>(SIGNED_IN_INDUSTRIES.map(norm));
export const isHidden = (industry: string | null | undefined) => hidden.has(norm(industry));
export const isSignedInOnly = (industry: string | null | undefined) => signedInOnly.has(norm(industry));

// Leaves out what this viewer may not see. Run before any place or median is worked out. Signed out unless told.
export const showable = <T extends { industry: string | null }>(docs: T[], signedIn = false) =>
  docs.filter((d) => !isHidden(d.industry) && (signedIn || !isSignedInOnly(d.industry)));
