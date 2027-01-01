export const SITE = "TermsRank";
// Signed by the PO, 21 Dec 2026: the share and search text for the site.
export const DESCRIPTION = "Discover companies that promise you more.";
// Signed by the PO, 21 Dec 2026: the headline when the home page is shared, and on the site's share picture.
export const SHARE_HEADLINE = "Know what you agree to.";
export const SHARE_TITLE = `${SITE}: ${SHARE_HEADLINE}`;
// Signed by the PO, 28 Dec 2026: the AI line moves off the banner on every page ("Our readings are made by
// AI.", signed 28 Dec) onto each reading, directly under its title, checked or not. An unchecked reading adds
// NOT_CHECKED; a checked one adds checkLine. Pages that list scores carry LIST_AI once, before their first list, linked
// to the method page. Share cards carry no AI line (no AI words on them), and show the check line only when the check
// stands. Emails carry none while they show no score, mark or finding.
export const READING_AI = "This reading was made by AI.";
export const NOT_CHECKED = "Not checked by us.";
export const LIST_AI = "Scores come from AI readings.";
// Signed by the PO in the privacy notice (lib/legal.ts); on the method page in place of "Our readings are made with
// Anthropic's Claude." now that the banner is gone (28 Dec 2026).
export const METHOD_AI = "An AI model, Claude, made by Anthropic, reads each document.";
export const checkLine = (on: string | null) => (on ? `Checked by us on ${on}.` : null);
// Signed by the PO (25 Dec 2026): reworded, so the page never reads as if a person checks every
// reading. The third line is the signed one, unchanged. First line signed by the PO, 27 Dec 2026 (the voice sweep).
export const METHOD_CHECK = [
  "A reading says whether we checked it.",
  "A check compares every finding with the document.",
  "A check covers the findings, not the marks.",
] as const;

// Signed by the PO on the page, 11 Dec 2026.
export const ORIGIN_LINE = "Built at Supabase Builder Day, Singapore, 10 December 2026.";
export const MAKER = { name: "Regal Pines", url: "https://www.regal-pines.com/" };
export const MADE_BY = "Made by Regal Pines."; // the whole footer. Signed by the PO, 11 Dec 2026.
// Under the Gambling list only, before its table. Signed by the PO, 7 Dec 2026 (the scope line).
export const GAMBLING_SCOPE = "These points do not check licences or safer gambling tools.";
// Signed by the PO, 21 Dec 2026: the CMO's pick, 13 Dec. A document the public guard hides (brief 5).
export const HELD_LINE = "We do not show this type of document yet.";
// Signed by the PO, 20 Dec 2026: a reading shown to signed-in people only, seen signed out.
export const SIGN_IN_TO_SEE = "Sign in to see this reading.";
// Signed by the PO, 22 Dec 2026: in the admin list of free readings, what each person has left.
export const ALLOWANCE_LEFT = (left: number, limit: number) => `${left} of ${limit} left`;
// Signed by the PO, 22 Dec 2026: Gambling and Adult show only to those who tick 18 or over.
export const OVER_18 = {
  heading: "What you see",
  label: "I am 18 or over. Show Gambling and Adult readings.",
  save: "Save", // only without scripts: the tick saves itself
  saved: "Saved.",
  failed: "That was not saved. Try again.",
  admin: "Admins see every reading.",
  // One sentence, with "Your account" as the link to the tick.
  gate: ["To see this, tick 18 or over in ", "Your account", "."],
} as const;
// Signed by the PO, 21 Dec 2026: admins only, beside a point 7 the recourse rule set.
export const RECOURSE_MARKER = "Label set by the recourse rule";
// Signed by the PO, 21 Dec 2026: admins only, on a hidden document's page.
export const adminHidden = (industry: string) => `Hidden from the public: ${industry}.`;
export const TAB_TITLE = "TermsRank: Terms and policies, ranked"; // Signed by the PO, 19 Dec 2026.

// Accounts by invitation. Signed by the PO, 11 Dec 2026, after a word count.
export const SIGNUP_CLOSED = "New accounts are by invitation.";
// Signing up, confirming an email and resetting a password. Signed by the PO, 20 Dec 2026.
export const SIGNUP = {
  consent: ["By creating an account, you accept our", "terms", "and", "privacy notice"] as const,
  weak: "Choose a longer password, at least 8 characters.",
  tooMany: "Too many tries. Please wait an hour.",
  failed: "We could not create that account. Try again later.",
  confirm: "Check your email for a link to confirm your account.",
  confirmed: "Your email is confirmed. Sign in to start.",
  link: "That link has expired or was used. Try signing in.",
  forgot: "Forgot your password?",
} as const;
// The email Supabase sends to confirm a new account. The PO pastes supabase/templates/confirm-signup.html into
// Authentication, Email Templates, Confirm signup, and the subject into its Subject box. Drafted by the CMO, signed by
// the PO, 22 Dec 2026 (the closing line is the PO's own). tests/welcome-email.test.ts keeps the template in step.
export const WELCOME_EMAIL = {
  subject: "One click away from joining TermsRank",
  preview: "Welcome to TermsRank! Confirm your email, then sign in to get started.",
  // Heading and footer signed by the PO, 28 Dec 2026: reading terms is for them, not work for us,
  // and a button is not a "link" to most people. The closing line is gone. Second body line signed by the PO, 28 Dec
  // 2026, later.
  heading: "Welcome to TermsRank",
  body: ["Press the button below to confirm your email address.", "Then sign in and see how your terms rank."],
  button: "Confirm my email",
  notYou: "Didn't sign up? You can ignore this message. Your account won't open without your confirmation.",
} as const;
// Drafted by the CMO, signed by the PO, 23 Dec 2026. The one email a person may ask for: when a reading they
// added goes live after a check or a hold, both of which a person does. A Gambling or Adult reading is never named in
// an email.
export const LIVE_EMAIL = {
  heading: "Emails",
  label: "Email me when a reading I added goes live after a wait.",
  // Signed by the PO, 27 Dec 2026 (the voice sweep): "looked at", not "checked", as that is not the findings check.
  scope: "Most readings finish while you watch, and those send no email. Only a reading that waited for us sends one.",
  subject: "Your reading is live on TermsRank",
  preview: "Thank you for adding it. We've looked at it. It's now on the site.",
  title: "Your reading is live",
  // kind arrives lower case: "terms of service" or "privacy policy".
  named: (company: string, kind: string) => `Thank you for adding the ${company} ${kind}. We've looked at it. It's now on the site.`,
  unnamed: "Thank you for the document you added. We've looked at it. It's now on the site.",
  seeReading: "See the reading",
  seeAdded: "See what you added",
  why: "You get this because you ticked the box in Your account.",
  stop: "Stop these emails",
} as const;
// Drafted by the CMO, signed by the PO, 23 Dec 2026: the page an email's stop link opens. No sign in needed.
export const STOP_EMAILS = {
  heading: "Stop these emails",
  line: "Press the button to stop emails about your readings going live.",
  button: "Stop these emails",
  done: "Done. These emails are off. Turn them back on in Your account.",
  unknown: "That link no longer works. Change this in Your account.",
} as const;
// Signed by the PO, 21 Dec 2026: a page of its own for creating an account, a hint for the password,
// and what a button says while it works.
export const SIGNUP_PAGE = {
  heading: "Create an account",
  hint: "Use at least 8 characters. No symbols needed.",
  toSignUp: "New here? Create an account.",
  toSignIn: "Have an account? Sign in.",
  password: "Password",
} as const;
export const BUSY = {
  signIn: "Signing in…",
  signUp: "Creating your account…",
  send: "Sending…",
  save: "Saving…",
  // Signed by the PO, 21 Dec 2026: what a button says while it works.
  publish: "Publishing…",
  signOut: "Signing out…",
  read: "Starting the reading…",
} as const;
// Signed by the PO, 21 Dec 2026: admins only, a document being read again or having its facts found.
export const READING_NOW = "Reading now…";
export const RESET = {
  title: "Reset your password",
  how: "Enter your email. We will send you a link.",
  send: "Send the link",
  sent: "If that email has an account, we sent a link.",
  heading: "Choose a new password",
  expired: "That link has expired. Ask for a new one.",
} as const;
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
// Signed by the PO, 22 Dec 2026. The account page, in four parts.
export const ACCOUNT_PAGE = {
  nav: "Your account",
  readings: "Your readings",
  left: (left: number, limit: number) => `${left} of ${limit} free readings left.`,
  counts: "A link we could not read does not count.",
  noLimit: "Admins have no limit.",
  added: "What you added",
  none: "You have not added a document yet.",
  states: { read: "Read", waiting: "Waiting for a check", reading: "Reading now", failed: "Could not read", repeat: "Read before", held: "Not shown yet" },
  paste: "Paste it",
  all: (n: number) => `Show all ${n}`,
  fewer: "Show fewer",
  signIn: "Email and password", // Signed by the PO, 22 Dec 2026
  email: "Email",
  data: "Your data",
  deleteLines: [
    "Deleting your account cannot be undone.",
    // Signed by the PO, 28 Dec 2026: the next two lines replace "The documents you added stay on the site."
    "Published documents you added stay on the site.",
    "Readings only you can see are deleted.",
    // Signed by the PO, 27 Dec 2026: the last two lines.
    "We keep only a scrambled form of your email.",
    "It stops free readings restarting with a new account.",
  ],
  password: "Your password",
  deleteButton: "Delete my account",
  deleting: "Deleting…",
  deleteQuestion: "Delete your account for good? This cannot be undone.",
  admin: "Admins cannot delete their account here.",
  deleted: "Your account is deleted.",
  failed: "We could not delete it. Try again.",
} as const;
// Signed by the PO, 11 Dec 2026. Added after review, so a live session alone cannot change the password.
export const ACCOUNT_CHECK = {
  current: "Current password",
  wrong: "Your current password did not match.",
} as const;

// Screen reader lines for the league table. Signed by the PO, 11 Dec 2026 (brief 3).
export const TABLE_CAPTION = "Ranked by score, highest first.";
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pick): one name for the score.
export const barLabel = (score: number) => `Protection score ${score.toFixed(1)} out of 100.`;
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pick): one name for the score. "Protection" heads the
// table's column, and "Protection score" names it everywhere else, the share card included.
export const SCORE_HEAD = "Protection";
// Signed by the PO, 28 Dec 2026 (his words, 12 words by his choice): a share card's place, with the day it was true. Was "{place}.
// Where it stood on {date}." The date still says the place may have moved since.
export const rankedOn = (ordinalPlace: string, count: number, key: keyof typeof LEAGUE_LONG, date: string) =>
  `Ranked ${ordinalPlace} of ${count} ${LEAGUE_LONG[key][0]} on ${date}.`;

// Brief 4, the leagues and the home page. Drafted by the CMO, signed by the PO, 13 Dec 2026.
export const HOME_HEADLINE = "Terms and policies, ranked"; // the PO's words, 18 Dec 2026
// Signed by the PO, 19 Dec 2026.
export const HOME_SUBHEAD = "The higher the score, the more they favour you.";
export const HOW_WE_SCORE = "How we score"; // the link name, signed 11 Dec 2026
export const leagueSummary = (median: number, count: number) => `Median ${median.toFixed(1)} across ${count} documents.`;
export const UNDER_TABLE = "A higher score means the document promises you more.";
export const DOC_POINTS_HEADING = "The eight points, in the document's own words";
export const NOT_READ_OFF = "Not read yet. New readings are switched off right now.";
export const SHOW_MORE = "Show 20 more";
// Signed by the PO, 30 Dec 2026: back to the first 20 once more are shown, so the page needn't stay long.
// The account page's signed "Show fewer" (22 Dec 2026), reused.
export const SHOW_FEWER = "Show fewer";
export const TABLE_CAPTION_LOW = "Ranked by score, lowest first.";
export const jointPlace = (ordinalPlace: string) => `joint ${ordinalPlace}`; // screen readers only, after "=10"
export const AUDIENCE_WORDS = { consumer: "For consumers", business: "For businesses" } as const;
export const KIND_PLURAL = { terms: "Terms of service", privacy: "Privacy policies" } as const;
const LEAGUE_NAME = {
  "consumer-terms": "consumer terms of service",
  "business-terms": "business terms of service",
  "consumer-privacy": "consumer privacy policies",
  "business-privacy": "business privacy policies",
} as const;
type LeagueName = keyof typeof LEAGUE_NAME;
export const leagueHeading = (key: LeagueName) => `${LEAGUE_NAME[key][0].toUpperCase()}${LEAGUE_NAME[key].slice(1)}`; // no ", ranked": the PO, 18 Dec 2026
export const rankLine = (ordinalPlace: string, count: number, key: LeagueName) => `${ordinalPlace} of ${count} in ${LEAGUE_NAME[key]}.`;
// Signed by the PO (25 Dec 2026): the score panel. The place and the table's median on one line.
export const rankWithMedian = (ordinalPlace: string, count: number, key: LeagueName, median: number) =>
  `${ordinalPlace} of ${count} in ${LEAGUE_NAME[key]} (median ${median.toFixed(1)}).`;

// The launch list. Signed by the PO, 17 Dec 2026.
export const RECENTLY_READ = "Recently read"; // existing words
export const COMING_SOON = "Coming soon";
export const startsOn = (date: string) => `From ${date}`;
export const notYetInForce = (date: string) => `This version takes effect on ${date}. It is not ranked yet.`;
export const parentLine = (parent: string) => `Parent company: ${parent}.`;
// Signed by the PO, 21 Dec 2026: a parent the reader found, saying only what its quote says.
export const providedLine = (parent: string) => `Provided by ${parent}.`;
export const ownedLine = (parent: string) => `Owned by ${parent}.`;
// A person's parent says "Parent company". The reader's says what its quote shows: who provides it, or who owns it.
export const companyLine = (parent: string, kind: string | null | undefined) =>
  kind === "owns" ? ownedLine(parent) : kind === "provides" ? providedLine(parent) : parentLine(parent);
// Signed by the PO, 21 Dec 2026: where a document says it applies, when it names one place or a few.
// "For people in Singapore." "For people in the United Kingdom and Ireland."
const WITH_THE = ["united kingdom", "united states", "european union", "european economic area", "netherlands", "philippines", "united arab emirates"];
const placeName = (p: string) => (WITH_THE.includes(p.trim().toLowerCase().replace(/^the /, "")) && !/^the /i.test(p.trim()) ? `the ${p.trim()}` : p.trim());
export const appliesLine = (where: string) => {
  const places = where.split(",").map(placeName).filter(Boolean);
  const list = places.length > 1 ? `${places.slice(0, -1).join(", ")} and ${places.at(-1)}` : places[0];
  return `For people in ${list}.`;
};
// The region follows the name, unless the name already says it: "Terms of Service (Singapore)" (29 Dec 2026).
export const withRegion = (kind: string, where?: string | null) =>
  where && !kind.toLowerCase().includes(where.toLowerCase()) ? `${kind}, ${where}` : kind;
// Signed by the PO, 21 Dec 2026: admins only, the field for it.
export const ADMIN_APPLIES_TO = { label: "Region", empty: "Not one place" } as const;
// Signed by the PO, 21 Dec 2026: admins only, one section to bring documents up to date.
// PENDING the PO's signature: the wait list, when the AI's spending limit is reached (26 Dec 2026).
export const WAIT_LIST = {
  // Admins only.
  heading: (n: number) => `Waiting for the AI: ${n}`,
  how: "The AI's spending limit was reached. New readings wait here instead of failing. Read them once the limit resets or is raised.",
  button: (n: number) => `Read ${n} now`,
  nightly: "The nightly job also reads up to six each night.",
  started: (n: number) => `${n} waiting readings started.`,
  // On the document's own page, for whoever added it.
  title: "Waiting to be read",
  line: "We have paused new readings for a short while. This one is kept and will be read soon. The page updates itself.",
} as const;
export const ADMIN_CATCH_UP = {
  heading: (n: number) => `Documents to update: ${n}`,
  how: "Some need a new reading. Others need only their region and parent. We use the text we hold. Each batch takes about two minutes.",
  button: (n: number) => `Update ${n}`,
  noText: (n: number) => `${n} have no text we hold. Use Read again on each.`,
} as const;
// Signed by the PO, 21 Dec 2026: admins only. The other documents show the most recent few until asked.
export const ADMIN_RECENT = {
  shown: 12,
  line: (n: number) => `The ${n} added most recently.`,
  all: (n: number) => `Show all ${n}, by name`,
  back: "Show the most recent",
} as const;
// Signed by the PO, 21 Dec 2026: admins only, the tidied list of documents.
export const ADMIN_LIST = {
  needsYou: (n: number) => `Needs you: ${n}`,
  others: (n: number) => `Other documents: ${n}`,
  add: "Add documents",
  find: "Find a document",
  findHint: "Company or address",
  findButton: "Find",
  showAll: "Show all",
  none: "No documents match.",
  noIndustry: "No industry",
  notSorted: "Not sorted",
  heads: { doc: "Document", industry: "Industry", state: "State", read: "Read on" },
  why: {
    publish: "Waiting to publish",
    failed: "Reading failed",
    region: "Region to check",
    parent: "Parent to check",
    recourse: "Recourse rule label",
    // Signed by the PO, 31 Dec 2026: admins only.
    industry: "Industry to check",
  },
} as const;
// Signed by the PO, 21 Dec 2026: admins only, a region or parent the AI suggested, to accept or reject.
export const ADMIN_SUGGESTED = {
  accept: "Accept",
  reject: "Reject",
  // Signed by the PO, 21 Dec 2026: admins only, which way a suggestion leans.
  lean: {
    accept: "Likely right. Accept if the quote names it.",
    reject: "Likely another role. Reject unless it names the provider.",
    // Signed by the PO, 21 Dec 2026: admins only, a region the text does not name.
    empty: "Likely for everywhere. Leave it empty and Save.",
  },
} as const;
// Signed by the PO, 21 Dec 2026: admins only. A page whose site refused our reader may be pasted by hand and
// published like any other (the PO, 22 Dec 2026).
// Signed by the PO, 22 Dec 2026. Admins only: a pasted text is checked against the page, copied again by an admin,
// and published at once if they agree.
export const ADMIN_COMPARE = {
  note: "Pasted text. Copy the page yourself and paste it here.",
  label: "The page's text, copied by you",
  button: "Compare and publish",
  busy: "Comparing…",
  passed: (f: number, n: number, qf: number, qn: number) => [`Published. ${f} of ${n} sentences matched.`, `${qf} of ${qn} quotes matched.`],
  failed: (f: number, n: number, need: number, qf: number, qn: number) => [
    "Not published. The two texts do not agree.",
    `${f} of ${n} sentences matched. We need ${need}.`,
    `${qf} of ${qn} quotes matched. We need all.`,
  ],
} as const;
export const ADMIN_PASTE = {
  how: "For pages our reader can't load, or PDFs. Add the page's address, then paste the text.",
} as const;
// Signed by the PO, 21 Dec 2026: admins only. How a pasted text was got, kept as the record of the method.
export const PASTE_HOW = {
  label: "How you got the text",
  choose: "Choose one",
  ways: { page: "Copied from the page", reader: "Reader view", pdf: "Saved as PDF", other: "Other" },
  missing: "Say how you got the text.",
} as const;
export type PasteHow = keyof typeof PASTE_HOW.ways;
export const isPasteHow = (v: unknown): v is PasteHow => typeof v === "string" && Object.hasOwn(PASTE_HOW.ways, v);
// Signed by the PO, 21 Dec 2026: admins only. A link to a document we hold already, not read again.
export const ADMIN_REPEAT = {
  state: "Repeat",
  note: (name: string) => `The same document as ${name}. Not read again.`,
} as const;
// Signed by the PO, 21 Dec 2026 ("merge if no issues"): admins only. A document the system held as not a main terms or policy.
// PENDING the PO's signature: admins only, on a held document's own page (26 Dec 2026). Why it is not ranked, and
// the way to show it.
export const ADMIN_HELD_HERE = "Admins only. The system held this as not a main document.";
export const ADMIN_HELD_KIND = {
  kinds: {
    rules: "Held: rules for using the service.",
    extra_agreement: "Held: an extra agreement for some users.",
    add_on: "Held: terms for one feature or place.",
    website_only: "Held: terms for the website only.",
  },
  show: "Show it anyway",
  shown: "Shown by a person.",
  list: (n: number) => `Held by the system (${n})`,
  note: "Not a main terms or policy. Each is shown with its quote.",
  // Signed by the PO, 27 Dec 2026: admins only. Where each held document shows.
  under: (names: string) => `Shown under ${names}.`,
  nowhere: "Shown nowhere yet.",
  missing: (names: string) => `It names these, which we do not show: ${names}.`,
} as const;
// Signed by the PO, 21 Dec 2026 ("merge if no issues"): the method page, what we rank.
// Every document is ranked when it says enough (the PO, 28 Dec 2026). Lines signed by the PO, 28 and 29 Dec 2026.
// The last says how a document joins the Government group; lib/gov-address.ts keeps to it.
export const METHOD_SCOPE = [
  "Extra terms rank if they answer 4 points themselves.",
  "The median counts main documents only.",
  // Signed by the PO, 1 Jan 2027: was "So does the By company table.", a table the company board replaced.
  "So does the company board.",
  "That way a company's extra terms never count twice.",
  "Government documents come from government web addresses.",
] as const;
// Signed by the PO, 21 Dec 2026: admins only. A person's check of one reading.
export const ADMIN_CHECK = {
  attest: "I compared every finding, and each Not found, with the document.",
  mark: "Mark as checked",
  someone: "Checked by someone else? Their name.",
  done: (on: string) => `Checked on ${on}.`,
  by: (name: string) => `Checked by ${name}.`,
  remove: "Remove the check",
  tick: "Tick the line first. Then mark it as checked.",
} as const;
// Signed by the PO, 31 Dec 2026: admins only, a document's industry. Moving a document out of Gambling or
// Adult needs a reason, and a reading only suggests such a move.
export const ADMIN_INDUSTRY = {
  reason: "Reason",
  reasonHint: "Needed to move it out of Gambling or Adult",
  suggested: (industry: string) => `The latest reading says ${industry}. To move it, choose that and give a reason.`,
  moved: (on: string, reason: string) => `Moved on ${on}: ${reason}`,
} as const;
// Signed by the PO, 21 Dec 2026: admins only, when an older version of a document applies.
export const ADMIN_VERSIONS = { until: (date: string) => `Until ${date}`, replaced: "Replaced" } as const;
// The arrows show no words. Screen readers hear these.
// Signed by the PO, 28 Dec 2026 (the site walkthrough): the carousel arrows' names for screen readers,
// after the row's own name ("Recently read: more").
export const CAROUSEL_TURN = { back: "back", on: "more" };
export const NEXT_INDUSTRIES = "Next industries";
export const PREVIOUS_INDUSTRIES = "Previous industries";
// OLD, signed by the PO on 17 Dec 2026: "You have used your three free readings." Signed by the PO, 20 Dec 2026:
// a person's free readings can now be more or fewer than three.
export const FREE_USED = "You have used your free readings.";
// Signed by the PO, 23 Dec 2026: a way on, under the box on the home page. A link we hold opens without a reading.
export const FREE_STILL = "You can still open any reading we hold.";
// Signed by the PO, 20 Dec 2026: under the search box, for a signed-in person with a limit. One reading is singular.
export const freeLeft = (n: number) => (n === 0 ? FREE_USED : n === 1 ? "You have 1 free reading left." : `You have ${n} free readings left.`);
// Signed by the PO, 20 Dec 2026: the whole site's limit for a day is reached.
export const SITE_FULL = "We have reached today's limit for new readings. Please try tomorrow.";
export const TOO_MANY_LINKS = "Too many links today. Try again tomorrow.";
// Signed by the PO, 21 Dec 2026 (was "By parent company"): many families come from "provided by" quotes, not ownership.
export const BY_PARENT = "By company";
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): was "Average score of each one's terms of service".
export const BY_PARENT_NOTE = "Average score of their terms of service.";
// Signed by the PO, 1 Jan 2027: the company board (the CMO's words, 31 Dec 2026, reworded for sets). The board names
// a company and its numbers only, never a word about the company.
export const COMPANY_BOARD = {
  // The PO, 1 Jan 2027: "change it to leaderboard" (was "Companies").
  heading: "Leaderboard",
  head: "Company",
  caption: "Companies, highest average Protection score first",
  count: (n: number) => (n === 1 ? "1 company" : `${n} companies`),
  // Signed by the PO, 1 Jan 2027: in the footnote under the board (moved there by the PO, 1 Jan 2027), so a company's number is
  // read as an average of documents we read, not a score of the company.
  note: "A company's score averages the documents we read.",
  // Signed by the PO, 1 Jan 2027: the board's median, from 5 companies, as a table's is from 5 documents.
  summary: (median: number, n: number) => `Median ${median.toFixed(1)} across ${n} companies.`,
} as const;
// Signed by the PO, 1 Jan 2027: a document page, its company's place, on its own line under the document's own.
export const companyPlace = (company: string, ordinalPlace: string, count: number) => `${company}: ${ordinalPlace} of ${count} companies.`;
// Signed by the PO, 1 Jan 2027: /admin, a company with Gambling or Adult documents and ordinary ones.
export const ADMIN_BOARD_CHECK = {
  heading: "Companies to look at",
  why: "This company has Gambling or Adult documents and ordinary ones. Check the ordinary ones are not gambling or adult before its row shows to the public.",
  button: "Looked: show its row",
} as const;
// Admin only (1 Jan 2027): a page whose site showed an earlier version again. The change check read and published
// nothing, so a person decides.
export const ADMIN_SWAP_BACK = {
  heading: (n: number) => `Pages showing an earlier version again (${n})`,
  why: "Its page showed a text we read before, so the nightly check read nothing and published nothing. The live reading stays.",
  times: (n: number, on: string) => (n === 1 ? `Seen once, on ${on}.` : `Seen ${n} checks in a row, last on ${on}.`),
  live: (labels: string) => `Live reading: ${labels}`,
  then: (labels: string, on: string) => `Our reading of that earlier text (${on}): ${labels}`,
  same: "Both readings give the same labels.",
  differ: "The two readings give different labels. Ask the PO before it is read again.",
  how: "Keep the live reading unless the swap has settled: seen twice in a row, a week apart. Then read it again from its page.",
  button: "Keep the live reading",
} as const;
// Heading and first line signed by the PO, 27 Dec 2026 (the after-link words, AFTER_LINK.paste).
export const PASTE_OWN = {
  heading: "Paste the text and we'll read it",
  how: "Copy the whole page and paste it here.",
  who: "Only you see the reading until we publish it.",
  label: "The document's full text",
  button: "Read it",
  short: "That's a bit short. We need at least 200 words.",
  long: "That's more than we can read in one go. Paste the terms on their own, without the rest.",
  closed: "You cannot paste text for this one.",
} as const;
export const AWAITING_OWN = "Only you see this until we publish it.";
export const AWAITING_OTHERS = "This reading is not published yet.";
export const lastUpdated = (date: string) => `Last updated: ${date}.`;
export const LEGAL_LINKS = { privacy: "Privacy", terms: "Terms" } as const;

// Share links and cards. Signed by the PO with "Merge now", 17 Dec 2026.
export const SHARE = { label: "Share", copy: "Copy link", copied: "Copied", linkedin: "LinkedIn", x: "X" } as const;
export const shareDescription = (score: string) => `Scored ${score} out of 100. See the exact words behind it.`;
export const shareText = (name: string, score: string) => `${name}: ${score} out of 100.`;
export const readOnCard = (date: string) => `Read on ${date}`;
// The PO's words, 18 Dec 2026. The points that count: one we looked for and did not find counts too.
// Signed by the PO, 21 Dec 2026: the open row on the league table, a link to the document's page.
export const OPEN_ROW = { full: "Read the full reading" } as const;
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): one form with the document page.
export const scoredOn = (points: number) => `Scored on ${points} of 8 points`;
export const CLARITY_SCORE = "Clarity score";
// Signed by the PO (25 Dec 2026): the clarity block on the score panel. The median shows only from 5 documents.
export const CLARITY_NOT_SCORED = "Not part of the score.";
// The button that opens every point, then closes them. "Close all": the PO's words, 19 Dec 2026.
export const allOpenLabel = (allOpen: boolean) => (allOpen ? "Close all" : "Open all");

// Clarity, measured in code. The old site's words, signed by the PO on 2 Dec 2026, brought back on 19 Dec 2026.
// Last line signed by the PO, 27 Dec 2026 (the voice sweep).
export const CLARITY_METHOD_INTRO = ["Clarity says how clearly a document is written.", "We work it out in code, from the text alone.", "We measure clarity with a formula, not an opinion."] as const;
export const clarityMeasureLines = (c: { gradeFull: number; gradeZero: number; sentFull: number; sentZero: number; minFull: number; minZero: number; wpm: number; headFull: number }) =>
  [
    ["Reading grade", `The Flesch Kincaid grade of the text. Grade ${c.gradeFull} or lower scores 100. Grade ${c.gradeZero} or higher scores 0.`],
    ["Sentence length", `The average number of words in a sentence. ${c.sentFull} or fewer scores 100. ${c.sentZero} or more scores 0.`],
    ["Length", `Minutes to read, at ${c.wpm} words a minute. ${c.minFull} minutes or less scores 100. ${c.minZero} or more scores 0.`],
    ["Headings", `Headings for every 1,000 words. ${c.headFull} or more scores 100. None scores 0.`],
    ["Defined terms", "Whether the text defines its terms. Any defined term scores 100. None scores 0."],
  ] as const;
export const CLARITY_METHOD_CURVE = "Between those points, the score moves in a straight line.";
export const clarityWeightsLine = (gradeW: number, definedW: number) =>
  `The reading grade counts ${gradeW === 2 ? "twice" : `${gradeW} times`}. Defined terms count ${definedW === 0.5 ? "half" : definedW}. The others count once each.`;
export const CLARITY_METHOD_AVERAGE = "Clarity is the weighted average, out of 100.";
// Signed by the PO, 19 Dec 2026: how we find headings a page does not mark.
export const HEADINGS_FOUND = ["Some pages mark few headings.", "Then we count short title lines before a paragraph."] as const;
// Signed by the PO, 21 Dec 2026 (replacing "Not used in the ranking."): clarity now orders equal scores.
export const CLARITY_NOT_RANKED = "It only orders documents with equal scores.";
// The table's clarity column and its order. Signed by the PO, 21 Dec 2026.
export const CLARITY_COLUMN = "Clarity";
export const TABLE_CAPTION_CLEAR = "Listed by clarity, clearest first. Places are by score.";
export const EQUAL_SCORES = "Equal scores share a place. The clearer document comes first.";
export const CLARITY_HEADING = "How clearly it is written";
export const CLARITY_TABLE = { measure: "Measure", value: "This version", score: "Score" } as const; // "Score": signed by the PO, 19 Dec 2026

// A newer version of the same document, signed by the PO, 18 Dec 2026.
export const newVersion = (date: string) => `A new version takes effect on ${date}.`;
export const REPLACED = "A newer version has replaced this one.";
export const SEE_NEW = "See the new version";
export const SEE_NOW = "See the version in force now";
export const SEE_OLD = "See the version it replaced";
export const replacedOn = (date: string | null) => (date ? `Replaced on ${date}` : "Replaced");

// Signed by the PO, 21 Dec 2026: admins only, in place of a batch button while a batch runs.
export const BATCH_WAITING = "These are reading now. You can start more in two minutes.";

// Signed by the PO, 21 Dec 2026: the method page, on the stricter rules for AI training and licences.
export const METHOD_STRICT = [
  "An opt-out is not a promise.",
  "If AI training starts on, they keep the right.",
  "Can they pass your content to others? Then they keep the right.",
  "Opting in scores one step below never doing it.",
] as const;

// Signed by the PO, 21 Dec 2026: the method page, on the one standard (event-8). Never call it the law.
// Signed by the PO, 1 Jan 2027: the method page, how a company's average is made (the company board, 1 Jan 2027). Each
// line answers one of the points the board was cleared on.
export const METHOD_COMPANIES = {
  heading: "Companies",
  lines: [
    "A set is what one person agrees to.",
    "It is one product's terms and privacy policy.",
    "A set's score is the average of its documents.",
    "A company's score is the average of its sets.",
    "Only documents we read count.",
    "They must be in force and ranked.",
    "A set may have one document.",
    "A regional version is a set of its own.",
    "The average describes the documents we read, not the company.",
    // Signed by the PO, 1 Jan 2027: the next line and the last, accuracy changes after the first signature.
    "It can change as we read more or documents change.",
    "A person decides which company a product belongs to.",
    "If we have it wrong, email support@termsrank.com.",
    "Gambling and Adult count only if you can see them.",
  ],
} as const;
export const METHOD_STANDARD_HEADING = "The standard";
export const METHOD_STANDARD = [
  "We judge every document against a fair deal for you.",
  "Our standard draws on the strongest laws, and goes further.",
  "The same standard applies wherever you live.",
  "A lawful document can still score low.",
  "A low mark never means a term is unlawful.",
  "Saying nothing firm scores below the middle.",
  "Running the service is not the same as profiling you.",
  "Sharing with companies that run the service is fine.",
  "Tracking you for ads needs your yes first.",
  "We read what documents say, not what apps do.",
] as const;

// Signed by the PO, 23 Dec 2026. The method page in five blocks, after an outside review: headings, and
// the heads and short cells of its two tables. Every other line on the page is signed already.
// Signed by the PO, 29 Dec 2026: what we keep of each page, on the method page. The second line only while
// the Archive copy is on.
export const METHOD_KEEP = ["We keep the text we read, with its date.", "We may ask the Internet Archive to save the page."];

export const METHOD_PAGE = {
  short: "In short",
  questions: "Eight questions, five answers",
  making: "How a reading is made",
  cols: { n: "No.", question: "Question", marked: "Marked", answer: "Answer", marks: "Marks", what: "What we count", full: "Scores 100", zero: "Scores 0", counts: "Counts" },
  weight: (w: number) => (w === 2 ? "Twice" : w === 1 ? "Once" : w === 0.5 ? "Half" : `${w} times`),
} as const;
export const clarityRows = (c: { gradeFull: number; gradeZero: number; sentFull: number; sentZero: number; minFull: number; minZero: number; wpm: number; headFull: number }) =>
  [
    { name: "Reading grade", what: "The Flesch Kincaid grade of the text", full: `Grade ${c.gradeFull} or lower`, zero: `Grade ${c.gradeZero} or higher`, key: "grade" },
    { name: "Sentence length", what: "Words in an average sentence", full: `${c.sentFull} or fewer`, zero: `${c.sentZero} or more`, key: "meanSentenceWords" },
    { name: "Length", what: `Minutes to read, at ${c.wpm} words a minute`, full: `${c.minFull} minutes or less`, zero: `${c.minZero} or more`, key: "minutesToRead" },
    { name: "Headings", what: "Headings for every 1,000 words", full: `${c.headFull} or more`, zero: "None", key: "headingsPer1000" },
    { name: "Defined terms", what: "Whether the text defines its terms", full: "Any defined term", zero: "None", key: "definedTerms" },
  ] as const;

// Signed by the PO, 21 Dec 2026: business documents, and what the ends of the scale mean.
export const METHOD_BUSINESS = ["Business customers often sign their own contract.", "We read the public one."] as const;
export const METHOD_ENDS = ["100 means every answer is in your favour.", "0 means the company keeps the right on every point."] as const;

// Signed by the PO, 21 Dec 2026: what an admin is told before reading again or removing a document.
export const ADMIN_CONFIRM = {
  readAgain: (company: string) =>
    `Read ${company} again? This is a new AI reading, which we pay for. It takes about a minute. The current reading stays up until the new one is ready, and its score may change.`,
  remove: (company: string) =>
    `Remove ${company}? Its reading, points and the text we hold are deleted for good. This cannot be undone. Anyone with its link will find nothing there.`,
} as const;

// Signed by the PO, 21 Dec 2026: the admin trial page. Admins only.
export const ADMIN_TRIAL = {
  how: "Each document is read again from the text we hold. Nothing on the site changes.",
  started: (n: number) => `Reading ${n} now. Reload this page in about three minutes.`,
  places: "Places are counted among the documents tried, in each one's own table.",
  open: "Select a document to see its labels.",
  choose: (n: number) => `Choose up to ${n} at a time. Mix kinds and industries.`,
  confirm: "Read these documents with the new instructions? Each is a new AI reading, which we pay for. Nothing on the site changes.",
} as const;

// PENDING the PO's signature: choosing the AI on the admin trial page (24 Dec 2026). Admins only.
// Signed by the PO, 31 Dec 2026: admins only, the trial page, what a trial says of the document itself.
export const ADMIN_TRIAL_FACTS = {
  industries: "Industries that move",
  kinds: "Consumer or business that move",
  industry: (was: string, will: string) => `Industry: ${was} now, ${will} tried.`,
  person: (was: string, will: string) => `Industry: set by a person as ${was}. Tried says ${will}.`,
  kind: (was: string, will: string) => `Consumer or business: ${was} now, ${will} tried.`,
  none: "none",
} as const;
export const ADMIN_READERS = {
  pick: "Read with",
  results: "Results from",
  fair: "For a fair test, choose documents read with the instructions now in use. Their live reading then differs only by the AI.",
  unfair: (version: string) => `Live reading made with ${version}, so instructions differ too.`,
  cost: (each: string, n: number) => `Cost at list price: US$${each} a reading, from ${n}.`,
  copy: "The comparison as text, to copy",
  quoteNow: "Quote now",
  quoteTried: "Quote tried",
  findingNow: "Finding now",
  none: "none",
  price: (input: number, output: number) => `US$${input} in, US$${output} out, a million tokens`,
} as const;

// Signed by the PO, 27 Dec 2026 (the voice sweep; drafted by the CMO): the email sent when an admin
// raises a member's free readings. A service email about their own account, so no stop link: it must never offer,
// ask, upsell or link to anything to buy, or it becomes marketing. Built as a template: a pack or a yearly
// supporter later changes only the subject, preview, heading, the first and third body lines and the "why" line, and
// those need their own review before any payment goes live.
export const MORE_READINGS = {
  subject: "You have more readings on TermsRank",
  preview: (n: number) => `You now have ${n} free readings. Here's how they work.`,
  heading: "You have more readings",
  given: "We've given you more free readings.",
  thanks: "Thank you for the links you've added so far.",
  now: (n: number) => `You now have ${n} free readings.`,
  left: (left: number) => `${left} of them are left to use.`,
  rulesHeading: "How readings work",
  rules: [
    ["If we've already read it, it's free."],
    ["If we can't open the page, it costs nothing."],
    ["A reading is used once we start reading.", "It still counts if the reading fails after that.", "If it can't start at all, we give it back."],
    // Rule 4, on extra terms kept off the site, dropped (signed by the PO, 28 Dec 2026): every document is
    // now ranked when it says enough.
    // Signed by the PO, 28 Dec 2026: government addresses now go up on their own.
    ["Some public sector documents wait until we've looked."],
    ["Pasted text uses a reading.", "We check the text before it's published.", "Only you see it until then."],
    ["If something looks wrong, write to support@termsrank.com.", "Quote the section, and we'll check it."],
  ],
  button: "See your readings",
  closing: ["Terms get clearer when more of us read them.", "Thank you for reading the small print with us."],
  why: "You get this because we raised your free readings.",
  notYou: "Not expecting this? Write to support@termsrank.com.",
} as const;

// Signed by the PO, 22 Dec 2026. Sites that block our reader, in public. The block is on our
// reader, not on people, so anyone may copy a page by hand and we read it.
// Reworded, signed by the PO, 28 Dec 2026 (the reader lines): "we", and "don't read", since most rows are our choice
// to respect a site's wish, not a block. Signed by the PO, 29 Dec 2026: the title, link and column move to
// "can't", as the home heading he signed on 28 Dec already says. The intro still says we follow each site's rules.
export const NOT_READ = {
  // Signed by the PO, 29 Dec 2026: the home section's words, so one idea has one name (was "Sites we don't
  // read"). The same for the link below.
  title: "Pages we can't read",
  intro: [
    "These sites don't let us read their terms.",
    "We follow their rules and never get round them.",
    // Signed by the PO, 27 Dec 2026 (the voice sweep): paste is closed for sites that reserve their text.
    "You can still read their terms on their own site.",
    "Signed in? Paste the text where we offer it.",
  ],
  reasons: {
    robots_all: "It asks all machines not to read that page.",
    robots_ours: "It asks us, by name, not to read that page.",
    tdm: "It asks machines not to use its text.",
    server_401: "Its terms sit behind a sign in.",
    server_403: "Its server turned us away twice.",
    server_429: "Its server turned us away for asking too often.",
    server_451: "Its server cited legal reasons for turning us away.",
  },
  others: (n: number) => `It lets ${n} named services in, but not us.`,
  paste: "Paste the text", // signed by the PO, 23 Dec 2026 (was "Paste it")
  // Signed by the PO, 29 Dec 2026: the column head says "Checked", so the value is the month alone (was
  // "Last checked {month}").
  checked: (month: string) => month,
  // Signed by the PO, 29 Dec 2026: "can't", as the title says (was "Why we don't read it").
  cols: { site: "Site", document: "Document", reason: "Why we can't read it", checked: "Checked" },
  empty: "No site keeps us out right now.",
  link: "Pages we can't read",
} as const;

// Drafted by the CMO, signed by the PO, 23 Dec 2026: the short list of sites our reader cannot read, last on
// the home page, and the call to join and paste them. Heading, lines and the join button reworded by the lead after an
// outside review, signed by the PO, 23 Dec 2026.
export const NOT_READ_HOME = {
  // Signed by the PO, 24 Dec 2026: the heading and the visitor's line, for the cards (option A).
  // Heading, member line and reasons signed by the PO, 28 Dec 2026 (the reader lines).
  // Signed by the PO, 28 Dec 2026 (the mobile feedback): "can't", as the lines under it say. Not "can't read
  // ourselves": that hints at a way round for sites that reserve their text, which have no paste box.
  heading: "Pages we can't read",
  // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass). Was one line: "Contribute to TermsRank. Make a free account, paste
  // the text, and we will score it for everyone." The heading line stays first.
  // Every paste waits for our check before it is published.
  visitor: ["Contribute to TermsRank.", "Make a free account and paste the text.", "We'll read it.", "Once we've checked it, everyone can see it."],
  // Third line signed by the PO, 28 Dec 2026: every paste waits for our check, as the visitor's line says.
  member: ["These sites don't let us read their terms.", "Where we offer a paste box, paste the text.", "Once we've checked it, everyone can see it."],
  // Signed by the PO, 24 Dec 2026: short, since the line above already says the account is free.
  join: "Join TermsRank",
  cost: "Each paste uses one of your free readings.",
  none: "No free readings left.",
  all: (n: number) => `See all ${n} sites`,
  // Signed by the PO, 24 Dec 2026: each card's front says to tap it; its back opens the page. No "Turn back": a tap on
  // the back flips it (the PO, 24 Dec 2026).
  // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): "See why", was "Tap to see why".
  card: { tap: "See why", open: "Open the page" },
  // Signed by the PO, 23 Dec 2026: why each site is listed, in the past tense, what the site did when we tried.
  why: {
    // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): the next line and both server lines.
    robots_all: "This site asks machines not to read this page.",
    robots_ours: "This site asks us not to read this page.",
    tdm: "This site asks machines not to use its text.",
    server_401: "This site asks us to sign in.",
    server_403: "This site turned us away.",
    server_429: "This site turned us away.",
    server_451: "This site turned us away for legal reasons.",
  },
} as const;

// Signed by the PO, 21 Dec 2026. Documents held as not a main document, shown under the company's main document.
// Signed by the PO, 27 Dec 2026: under a point this kind of document is not expected to answer, a link to
// our reading of the company's other main document.
export const SEE_OTHER = {
  privacy: (company: string) => `See our reading of ${company}'s privacy policy.`,
  terms: (company: string) => `See our reading of ${company}'s terms.`,
} as const;

// Signed by the PO, 27 Dec 2026: admins only. An add-on's score with the points it leaves unsaid taken from
// the documents it names. A preview: never shown to the public or ranked.
export const ADMIN_PREVIEW = {
  summary: (alone: string, filled: string) => `Preview: ${alone} alone, ${filled} with what it names.`,
  note: "Admins only. Never shown to the public or ranked.",
  head: ["Point", "Its own label", "Used", "From", "Others say"],
  own: "Its own",
  differs: (points: string) => `Named documents differ on points ${points}. Read both.`,
} as const;

// Signed by the PO, 27 Dec 2026: the bundle trial page, reworded with action verbs. Admins only.
export const ADMIN_BUNDLE = {
  link: "Combine add-ons with their main documents",
  title: "Combine add-ons with their main documents",
  note: "Admins only. A trial, never shown to the public or ranked.",
  how: "Each chosen add-on is read together with what it names.",
  head: ["Choose", "Add-on", "Combined with", "Result"],
  chosen: (n: number, names: string) => (n ? `${n} chosen: ${names}.` : "None chosen yet."),
  button: (n: number) => (n ? `Combine and read ${n} add-on${n === 1 ? "" : "s"}` : "Choose add-ons to combine"),
  tooMany: (n: number) => `Choose ${n} or fewer.`,
  choose: (n: number) => `Up to ${n} at a time.`,
  busy: "Starting…",
  confirm: (n: number, names: string) => `Combine and read ${n}: ${names}? Each is a new AI reading, which we pay for.`,
  started: (n: number) => `Reading ${n} now. Reload this page in about three minutes.`,
  none: "Choose at least one add-on whose documents we hold.",
  off: "Readings are switched off.",
  noAddOns: "No add-ons name a document we hold.",
  long: (n: number) => `${n} not read: a document is too long to read whole.`,
  failed: "The combined reading failed.",
  notYet: "Not combined yet.",
  summary: (alone: string, rule: string, together: string) => `${alone} alone, ${rule} by the rule, ${together} combined.`,
  results: "Combined readings",
  resultHead: ["Point", "Its own label", "By the rule", "Combined", "Taken from", "What it says"],
} as const;

// Signed by the PO, 28 Dec 2026: on the page of a document that is not a
// main one, the documents its own text says also apply, one a line, linked where we have read them. The reader's list
// says only that they also apply, so the line never says which one is the main one. Every document is ranked when it
// says enough.
// Signed by the PO, 28 Dec 2026: in search results, over documents we read that answer too few points to
// rank. They are listed by name, with no number.
export const SEARCH_UNRANKED = "We read these, but they answer too few points.";

// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass).
// Search with no result. The search words are shown as typed, escaped like any text.
export const searchNone = (q: string) => [`We haven't read anything called “${q}” yet.`, "Paste a link to its terms and we'll read it."];
export const LEAGUE_EMPTY = ["We haven't ranked any of these yet.", "Know one? Sign in and paste its link."];
// The 404 page, and the skip link at the top of every page.
export const NOT_FOUND = {
  line: ["We can't find that page.", "It may have moved."],
  back: "Back to the leaderboard",
  // Signed by the PO, 29 Dec 2026: the tab title of a page that isn't there.
  title: "Page not found",
};
export const SKIP = "Skip to the leaderboard";
// On /not-read, the server's own words sit under this.
export const SITE_SENT = "What the site sent";
// The legend for the marks on a document page.
export const MARK_KEY = { C: "Dot on the left: in your favour.", R: "Dot on the right: not in your favour.", X: "Dashed: we didn't find it." };

export const ADDS_TO = {
  lead: "It says these also apply:",
  together: "Read them together.",
  // A document that is not main and answers fewer than 4 points itself: no number, in its place this line.
  // Signed by the PO, 29 Dec 2026: the card's words, so the card and the page agree (was "It answers too few
  // points on its own to rank.").
  tooFew: "Not enough found to rank.",
} as const;

export const SUB_DOCS = {
  heading: (company: string) => `Other documents from ${company}`,
  intro: "We read these, but do not rank them.",
  line: ["We do not rank this document.", "We rank only main terms and privacy policies."],
  points: "What it says",
} as const;

// Signed by the PO, 22 Dec 2026: the home page's list of the documents read most in the last seven days, under
// Recently read. Called Trending, as other spans (a day, a month) may come later.
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): was "Trending". The list covers seven days.
// Signed by the PO, 28 Dec 2026, later (the mobile feedback): "Trending" again, as shares may count too. A section
// heading only, never a tag on a row (the CMO).
export const MOST_READ = "Trending";

// Signed by the PO, 22 Dec 2026. A link to a page that is not terms or a privacy policy.
export const FIND_TERMS = {
  notLegal: "That page is not a terms or privacy page.",
  none: "We could not find its terms. Paste the link to them.",
} as const;

// Admins only: plain words for what went wrong, by the code an action sends back. Shown on /admin, and beside the
// paste box on a failed reading's page.
export const ADMIN_PROBLEMS: Record<string, string> = {
  address: "That address cannot be read.",
  allowance: "That number was not saved. Use 0 to 1000.",
  busy: "That one is still reading. Wait for it to finish.",
  changed: "That reading changed after you opened this page. Check it again.",
  date: "That date was not saved. Use a real date.",
  industry: "Choose an industry from the list.",
  "left-out": "We do not read that site.",
  name: "Give a company name.",
  "no-account": "No account has that email. They must sign up first.",
  "allowance-save": "That was not saved. Try again.",
  off: "Readings are switched off.",
  replaced: "A newer version replaces that document.",
  replaces: "It can only replace an older version of the same kind.",
  save: "That was not saved. Try again.",
  attest: ADMIN_CHECK.tick,
  short: "Paste at least 200 words.",
  how: PASTE_HOW.missing,
  // Signed by the PO, 31 Dec 2026: admins only.
  reason: "Give a reason to move it out of Gambling or Adult.",
};

// PENDING the PO's signature: admins only, the numbers page (23 Dec 2026).
export const ADMIN_NUMBERS = {
  link: "Numbers",
  title: "Numbers",
  lede: "Counts include Gambling and Adult unless a line says otherwise.",
  cols: { what: "Count", day: "Last 24 hours", week: "Last 7 days", all: "All time" },
  rows: {
    read: "Documents read",
    adult: "Of these, Gambling or Adult",
    runs: "Reading runs",
    members: "New members",
    over18: "Ticked 18 or over",
    views: "Page views",
  },
  notes: {
    runs: "Reading runs are counted from 22 December 2026.",
    members: "A member counts once their email is confirmed.",
    views: "Page views count whole days in Singapore: today, and the last 7 days.",
  },
  ranked: (all: number, open: number) => `Ranked now: ${all}. Shown to everyone: ${open}.`,
  busiest: (count: number, day: string) => `Busiest day: ${count} documents read on ${day}.`,
  next: (at: number, what: string, left: number) => `Next: ${at} ${what}, ${left} to go.`,
  nextWhat: { read: "documents read", members: "members" },
  moves: "Biggest moves",
  movesOn: (then: string, now: string) => `Places on ${then}, then ${now}.`,
  movesWait: "Moves show once two days of places are kept.",
  movesNone: "No place has moved.",
  sets: { public: "As everyone sees the tables", all: "With Gambling and Adult" },
  moveCols: { doc: "Document", table: "Table", then: "Then", now: "Now", move: "Move" },
  viewed: "Most viewed, last 7 days",
  viewedCols: { doc: "Document", industry: "Industry", views: "Views" },
  fresh: "New this week",
  // Signed by the PO (25 Dec 2026): admins only, what readings cost.
  spend: "Reading costs",
  spendCols: { what: "Readings", today: "Today", month: "This month" },
  spendRows: { live: "Live readings", trials: "Trials" },
  spendCell: (readings: number, usd: number) => `${readings} for US$${usd.toFixed(2)}`,
  spendNote: "At list price, from the tokens each reading used. Days are Singapore days. Live readings are priced as the live AI. The facts call is not counted.",
  freshCols: { doc: "Document", industry: "Industry", added: "Added" },
  none: "None yet.",
  noIndustry: "Not sorted",
  // Scores by group (24 Dec 2026).
  groups: "Scores by group",
  groupsOn: (now: string, then: string | null) => (then ? `On ${now}, against ${then}.` : `On ${now}.`),
  groupsWait: "Scores by group show from the first night after this update.",
  groupsHow: [
    "As everyone sees the tables: Gambling and Adult are left out.",
    "Under 5 documents, only the count shows.",
    "From 10, the median's 95% range shows, and groups are ranked.",
    "Where two ranges overlap, the gap may be chance.",
    "A group mixes terms and privacy policies, which score differently.",
    "No move shows when any document was read with other instructions.",
  ],
  groupSets: { tables: "By table", countries: "By country", industries: "By industry" },
  groupCols: {
    name: "Group",
    n: "Documents",
    split: "Terms, privacy",
    median: "Median",
    average: "Average",
    range: "95% range",
    change: "Median move",
  },
  methodChanged: "Method changed",
  allTables: "All tables",
  noCountry: "No country named",
  otherIndustry: "Other",
} as const;

// Signed by the PO (25 Dec 2026): the masthead link to the mission page.
export const MISSION_NAV = "Mission";

// Signed by the PO, 28 Dec 2026 (the CMO's pick): the button that opens the masthead links on a phone.
export const MENU = "Menu";
// Signed by the PO, 29 Dec 2026: the same button once the links are open, so it says what a tap does next.
export const MENU_CLOSE = "Close";

// Signed by the PO (25 Dec 2026): reading twice. The unsteady line is
// 14 words, split in two to keep the 10 word rule; the words are unchanged.
export const UNSTEADY = "Our readings did not agree on this point. It is not scored yet.";
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): where the third reading comes from.
// Signed by the PO, 29 Dec 2026: the first two lines name Claude, not AI, which METHOD_AI just before them
// already names (were "AI reads each document at least twice." and "Where two readings differ, AI reads it a third
// time."). Claude, not "it": "it" could reach back to Anthropic or to the document (29 Dec 2026).
export const METHOD_TWICE = [
  "Claude reads each one at least twice.",
  "If two readings differ, Claude reads a third time.",
  "A label shows only where two readings agree.",
  "If all three differ, that point is not scored.",
];
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): was "We keep your email only to sign you in.", which left out the
// readings emails and the scrambled email.
export const EMAIL_USE = "We use your email only for your account.";


// PENDING the PO's signature: admins only, the page that settles the documents read before reading twice (26 Dec 2026).
export const ADMIN_SETTLE = {
  link: "Settle earlier readings",
  title: "Settle earlier readings",
  how: [
    "These documents were read once before reading twice began.",
    "Each was read twice more from the same text.",
    "Each point takes the label two of three readings share.",
    "Where all three differ, the point is not scored.",
  ],
  expected: "The audit expects these totals.",
  found: "This plan has",
  stop: "The plan differs from the audit. Nothing can be written.",
  button: "Settle all documents now",
  busy: "Settling…",
  question: "This changes the labels on every document listed. It runs once. Go ahead?",
  done: "Settled. The earlier readings are kept.",
  already: "These readings have been settled already.",
  failed: "Nothing was written. The database refused the plan.",
  notReady: "The database step for this page has not run yet.",
} as const;

// Signed by the PO (26 Dec 2026): the score panel. The main score gets its own heading, the place leads with "Ranked",
// the median sits under it, and the points heading carries how many points count.
export const MAIN_SCORE = "Protection score";
// PENDING the PO's signature: the industry section when a choice has no industry with three ranked documents
// (the art director, 26 Dec 2026).
// Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): no "ToS", and one form for the points count everywhere.
const LEAGUE_LONG = {
  "consumer-terms": ["consumer terms of service", "terms"],
  "business-terms": ["business terms of service", "terms"],
  "consumer-privacy": ["consumer privacy policies", "privacy policies"],
  "business-privacy": ["business privacy policies", "privacy policies"],
} as const;
export const industryEmpty = (key: keyof typeof LEAGUE_LONG) => `We show an industry once three of its ${LEAGUE_LONG[key][1]} are ranked.`;
export const rankedLine = (ordinalPlace: string, count: number, key: keyof typeof LEAGUE_LONG) => `${ordinalPlace} of ${count} ${LEAGUE_LONG[key][0]}.`;
export const pointsHeading = (points: number) => `Scored on ${points} of 8 points`;
// Signed by the PO, 28 Dec 2026 (the CMO's pass): over the points of a document that shows no number, which was
// "Scored on {n} of 8 points" though nothing was scored.
export const answersHeading = (points: number) => `${points} of 8 points found`;
// Signed by the PO, 28 Dec 2026 (the CMO's pass): on a card with no number.
export const CARD_TOO_FEW = "Not enough found to rank.";
// Signed by the PO (26 Dec 2026), the art director's words: both medians on the score panel. The median is the
// document's own industry inside its table, shown only from 5 documents.
export const industryMedianLine = (median: number) => `Industry median ${median.toFixed(1)}`;

// Signed by the PO, 27 Dec 2026 ("Signed, build it"): every screen after a link is added, warmer, always with a reason,
// thanking the person for their effort (drafted by the CMO). Each entry in a list is its own line on screen. No humour,
// and no refund: a reading we hide is live for the person who added it alone (the PO's rulings, 27 Dec 2026).
// Reworded in the voice sweep, signed by the PO, 27 Dec 2026: "we", no internal words.
// Signed by the PO, 30 Dec 2026: on the reading screen, for the person who added the link only (the PO's verb, the
// CMO's trim: "loading" dropped, as the site never calls this a loading screen). The reading carries on and shows in the corner box (READING_BOX), a bar along the bottom on a phone. Was the
// line "You can follow it at the bottom of the screen." above a "Carry on browsing" button (signed 30 Dec 2026); the PO
// found that less friendly, so the line went and the button says what it does.
export const CARRY_ON = { button: "Minimise this screen" } as const;
export const AFTER_LINK = {
  // A held document, seen by the person who added it: one boxed paragraph where the score would sit (the PO, 27 Dec
  // 2026: "our text cannot be fragmented like that"). Each entry is a sentence; they show together as one paragraph.
  heldOwn: {
    // The PO's own words, signed 28 Dec 2026. The first two sentences run past ten words, signed as they stand.
    addOn: (company: string) => [
      `It seems this document isn't ${company}'s main terms or privacy policy.`,
      "We cannot score this document alone and neither can this reading appear on the leaderboard.",
      "Thank you for contributing.",
      "You can still access this reading anytime in Your account.",
    ],
    // Signed by the PO, 27 Dec 2026.
    publicBody: [
      "Thank you for adding this.",
      "It looks like a government or public sector document.",
      "We look at these before they go on the leaderboard.",
      "Until then, you can open it from Your account.",
    ],
    // Signed by the PO, 27 Dec 2026.
    seeMain: (company: string) => `Read ${company}'s main terms.`,
  },
  heldOthers: {
    // Signed by the PO, 27 Dec 2026 (the voice sweep).
    addOn: ["This looks like extra terms, not the main ones.", "We rank only each service's main terms and privacy policy."],
    publicBody: ["This looks like a government or public sector document.", "We look at these before they show.", "Once we've looked, it may go on the site."],
    seeMain: (company: string) => `Read ${company}'s main terms.`,
  },
  back: "Back to the leaderboard.",
  reading: {
    title: "Reading the small print",
    // Written and signed by the PO, 28 Dec 2026 ("a few minutes" from the CMO's pass, the PO's pick). Was "This can take a minute or two.", "Long
    // documents take longer." and "The page updates itself. No need to refresh."
    // Signed by the PO, 30 Dec 2026 (the CMO's pass): "here" dropped from the second line, which now sits
    // above a button to leave. Was "It can take a few minutes. Your reading will be ready here shortly."
    lines: ["We're taking a closer look at what you've been asked to agree to.", "It can take a few minutes. Your reading will be ready shortly."],
  },
  waiting: {
    title: "Your link is in the queue",
    lines: ["We've paused new readings for a while.", "Yours is kept. We read a few each night.", "It could be a day or two.", "Nothing to do. The page updates itself."],
  },
  failed: {
    // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): was "We couldn't read that one."
    title: "We couldn't read this page.",
    // Only to the person who added it, and only where the AI never answered.
    noCost: "Thanks for trying. This cost you nothing.",
    // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass): "Got the page with the full text? Try that." dropped. The sign-in lines
    // show signed out, only where anyone signed in may paste the text.
    footer: ["Some sites don't let us in, or need a browser."],
    signInPaste: ["Have the text? Sign in and paste it.", "Once we've checked it, everyone can see it."],
    // Signed by the PO, 29 Dec 2026 (the CMO's pass): joined to a reason's next step, only where a paste box
    // follows ("Try the page that holds the full terms, or paste the text below."). Replaces "You can paste the text
    // yourself below."
    orPaste: ", or paste the text below",
    // The reason a link could not be read, by what went wrong (lib/after-link.ts matches each to its cause).
    reasons: {
      notFull: ["That isn't a full address. Start it with https://"],
      notHttps: ["We only read https addresses. Most sites have one."],
      cannot: ["We couldn't make sense of that address."],
      redirects: ["That address sent us round in circles."],
      // Signed by the PO, 28 Dec 2026 (the site walkthrough, the CMO's pass).
      robots: ["This site asks machines not to read this page.", "We follow that."],
      reserved: ["This site asks machines not to use its text."],
      timeout: ["The page took too long to answer. Try again later."],
      wontOpen: ["The page wouldn't open for us."],
      refused: ["That site wouldn't let us in."],
      notPage: ["That address doesn't lead to a web page."],
      noTerms: ["We looked, but couldn't find the terms on that page.", "Paste the link to the terms themselves."],
      little: ["That page has very little text on it.", "Try the page that holds the full terms."],
      stopped: ["We had to stop partway. Sorry about that.", "Try again in a few minutes."],
      off: ["New readings are off for a while.", "You can still read anything already on the site."],
    },
  },
  paste: {
    short: ["That's a bit short. We need at least 200 words."],
    long: ["That's more than we can read in one go.", "Paste the terms on their own, without the rest."],
    // Why pasting is closed, one reason each.
    reserved: ["This site asks machines not to use its text.", "Pasting isn't open for it either."],
    neverRead: ["We've chosen not to read this site.", "Pasting isn't open for it either."],
    usedUp: ["This page has had all its pastes for now.", "You can still read anything already on the site."],
    notYours: ["Only whoever added this link can paste for it."],
  },
  home: {
    address: ["We need a full link, starting with https."],
    save: ["Something went wrong on our side. Try once more."],
    busy: ["You've added plenty today, thank you.", "More tomorrow."],
    full: ["Today's readings are all used up.", "Try again tomorrow.", "You can still read anything already on the site."],
    off: ["New readings are off for a while.", "You can still read anything already on the site."],
    limit: ["You've used your free readings.", "You can still read anything already on the site."],
  },
  signIn: "Sign in and we'll read it. It's free.",
  // Signed by the PO, 29 Dec 2026 (his own edit of the CMO's pass): a reading waiting for our check, as a
  // heading and one paragraph. The heading and the reason are for anyone who sees it; "own" only for the member who
  // added it. "link" covers every reason a linked page waits, without naming one.
  notPublished: {
    heading: "Not published yet",
    pasted: ["This reading was made from pasted text.", "Before we publish it, we'll check that text against the company's own page.", "There's no fixed time for this."],
    link: ["Before we publish this reading, we'll take a closer look at the page it came from.", "There's no fixed time for this."],
    own: ["Until then, you'll find it in your account.", "Thank you for adding it."],
  },
} as const;

// Signed by the PO, 29 Dec 2026: the admin content page, so the team can choose what to post from what the public
// sees. Admins only. Each table also downloads as a CSV file, one document ID across every table. The shorter page's
// lines were signed separately, also 29 Dec 2026.
export const ADMIN_CONTENT = {
  link: "Content",
  title: "Content",
  // The signed lede, split so the page shows the rules under the summary without depending on the order.
  intro: "What we can post about, from what the public sees.",
  rules: [
    "Gambling and Adult are left out.",
    "Every table downloads as a CSV file for a spreadsheet.",
    "In the CSV files, the ID column matches across tables.",
  ],
  more: "Numbers has industries, countries and milestones.",
  // Signed by the PO, 29 Dec 2026: the shorter page. A one-line summary, "show all", and trimmed changes.
  summary: (x: { soon: number; newDenied: number; moved: number; top: string | null }) =>
    [
      `${x.soon} document${x.soon === 1 ? " takes" : "s take"} effect within 14 days`,
      `${x.newDenied} new page${x.newDenied === 1 ? "" : "s"} we can't read this week`,
      `${x.moved} moved 3 or more places this week`,
      ...(x.top ? [`Most viewed this week: ${x.top}`] : []),
    ].join(" · "),
  showAll: (n: number) => `Show all ${n}`,
  showTop: (n: number) => `Show the top ${n}`,
  allInCsv: "Every row is in the CSV file too.",
  quiet: "No big moves this week.",
  smaller: (n: number) => (n === 1 ? "1 smaller move is in the CSV file." : `${n} smaller moves are in the CSV file.`),
  placeOf: (place: number, of: number) => `${place} of ${of}`,
  csv: "CSV",
  contents: "On this page",
  download: (title: string) => `Download ${title} (CSV)`,
  count: (n: number) => (n === 1 ? "1 row" : `${n} rows`),
  csvOnly: "Too long to show here. Download it to see every row.",
  empty: "Nothing here yet.",
  tables: {
    documents: { title: "Documents", about: "Every public document, most viewed this week first." },
    points: { title: "Eight points", about: "Each document's answer on every point, with its first quote." },
    changes: { title: "Changes", about: "Moves in score or place over 7 and 28 days." },
    upcoming: { title: "Coming up", about: "Documents that take effect later, soonest first." },
    notRead: { title: "Pages we can't read", about: "Sites that refuse our reader, and how often people looked." },
  },
  cols: {
    id: "ID",
    company: "Company",
    document: "Document",
    audience: "For",
    kind: "Kind",
    industry: "Industry",
    country: "Country",
    score: "Score",
    clarity: "Clarity",
    answered: "Scored on (of 8 points)",
    status: "Status",
    place: "Place",
    of: "Out of",
    median: "Table median",
    inForce: "In force from",
    readOn: "Read on",
    checked: "Checked by us",
    views1: "Views today",
    views7: "Views, 7 days",
    views28: "Views, 28 days",
    page: "TermsRank page",
    source: "Source",
    point: "Point",
    pointName: "Point name",
    answer: "Answer",
    marks: "Marks (of 100)",
    quote: "Quote",
    section: "Section",
    moreQuotes: "Other quotes",
    table: "Table",
    window: "Over",
    since: "Since",
    oldPlace: "Old place",
    newPlace: "New place",
    oldScore: "Old score",
    newScore: "New score",
    why: "Why",
    daysToGo: "Days to go",
    soon: "Within 14 days",
    site: "Site",
    reason: "Why we can't read it",
    lookedUp: "Times looked up, all time",
    added: "Added on",
    newThisWeek: "New this week",
  },
  audience: { consumer: "Consumer", business: "Business" },
  status: { ranked: "Ranked", upcoming: "Upcoming", unranked: "Not ranked" },
  why: { version: "New version", method: "Method changed", score: "Score changed", others: "Others moved" },
  window: (days: number) => `${days} days`,
  yes: "Yes",
  no: "No",
} as const;

// Signed by the PO, 29 Dec 2026: on /admin, why a link waits, so a check starts in the right place.
export const ADMIN_HELD_WHY = {
  name: "The name doesn't match the site's address. Check it's the company's own site.",
  link: "The site's home and legal pages don't link here. Some sites turn our check away. Check it's the right document.",
  // Signed by the PO, 30 Dec 2026: admins only, a site we publish under other names.
  other: (names: string) => `We've published this site as ${names}. Check which name fits.`,
} as const;

// Signed by the PO, 29 Dec 2026: Admin in the masthead, with how many documents need an admin.
export const ADMIN_NAV = {
  link: "Admin",
  count: (n: number) => `Admin (${n})`,
  label: (n: number) => (n === 1 ? "Admin, 1 document needs you" : `Admin, ${n} documents need you`),
} as const;

// Signed by the PO, 29 Dec 2026: the corner box that follows a member's own reading. Words from the CMO, 29 Dec 2026.
// Status words only. Signed by the PO, 30 Dec 2026: "Carry on browsing." dropped from the reading line, as
// the box only shows once the reading screen is minimised. Was "It can take a few minutes. Carry on browsing."
export const READING_BOX = {
  reading: { title: "Reading the small print", line: "It can take a few minutes.", link: "See how it's going" },
  ready: { title: "Your reading is ready", link: "Read it" },
  // Read, waiting for our check: the signed heading, and a link to the page that explains.
  check: { title: "Not published yet", line: "We've read it. We check before we publish.", link: "See why" },
  failed: { title: "We couldn't read this page", line: "Sometimes a site keeps us out, or a reading fails.", link: "See why and what you can do" },
  queue: { title: "In the queue", line: "Yours is kept. It could be a day or two." },
  more: (n: number) => `and ${n} more running`,
  spoken: (address: string) => `Your reading of ${address} is ready.`,
  spokenCheck: (address: string) => `We've read ${address}. It's not published yet.`,
} as const;
