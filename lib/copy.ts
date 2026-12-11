export const SITE = "TermsRank";
export const DESCRIPTION =
  "Paste a link to any terms or privacy policy. AI answers eight questions with exact quotes. Then it ranks the document.";
export const BANNER = "Readings are made by AI. No person has checked them yet.";

// Signed by the PO on the page, 11 Dec 2026.
export const HOME_HEADLINE = "Fair terms, ranked.";
export const DOC_QUESTION = "What did you agree to?"; // moved here from the home page
export const ORIGIN_LINE = "Built at Supabase Builder Day, Singapore, 10 December 2026.";
export const MADE_BY = "Made by Regal Pines."; // the whole footer. Signed by the PO, 11 Dec 2026.
export const TAB_TITLE = "TermsRank: Fair terms, ranked."; // the browser tab. Signed by the PO, 11 Dec 2026.

// Accounts by invitation. Signed by the PO, 11 Dec 2026, after a word count.
export const SIGNUP_CLOSED = "New accounts are by invitation.";
export const ACCOUNT = {
  title: "Your account",
  heading: "Change your password",
  newPassword: "New password",
  again: "Type it again",
  save: "Save password",
  done: "Your password is changed.",
  short: "Use at least 8 characters.",
  match: "The two passwords do not match.",
  failed: "We could not change it. Try again.",
} as const;
// Signed by the PO, 11 Dec 2026. Added after review, so a live session alone cannot change the password.
export const ACCOUNT_CHECK = {
  current: "Current password",
  wrong: "Your current password did not match.",
} as const;

// Screen reader lines for the league table. Signed by the PO, 11 Dec 2026 (brief 3).
export const TABLE_CAPTION = "Ranked by score, highest first.";
export const barLabel = (score: number) => `Score ${score.toFixed(1)} out of 100.`;
