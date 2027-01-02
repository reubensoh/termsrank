import { SITE } from "./copy";

// Our own privacy notice and terms of use. Drafts of 7 Dec 2026, with the facts brought up to date.
// Read and signed by the PO on 17 Dec 2026; a further review comes before wider launch. If a fact is ever emptied, both
// pages answer "not found" and nothing links to them, so a blank can never show.
export const LEGAL_FACTS = {
  // Signed by the PO, 22 Dec 2026: the terms' change rule.
  // Signed by the PO, 27 Dec 2026: the scrambled email lines, and the voice sweep (the more readings email, the terms'
  // AI line).
  // Signed by the PO, 28 Dec 2026: deleting an account deletes readings only its owner can see.
  // Signed by the PO, 28 Dec 2026: views and shares are counted, never who did either.
  signed: "29 December 2026", // the latest change. Move it with every change to the words
  company: "Regal Pines Pte. Ltd., UEN 202603364D, Paya Lebar Square, 60 Paya Lebar Road, #06-028, Singapore 409051.",
  hostLogs: "one day", // Vercel Pro without Observability Plus, read in its docs on 17 Dec 2026
  keepEmails: "two years", // this and the next two are kept by hand: nothing deletes on a timer
  keepAccounts: "two years", // signed by the PO, 20 Dec 2026: an account with no sign in for this long is deleted
  keepCopies: "one year", // after a reading stops showing
};
export type LegalFacts = typeof LEGAL_FACTS;
export const legalReady = (f: LegalFacts = LEGAL_FACTS) => Object.values(f).every((v) => v.trim() !== "");

export type Section = { heading: string; lines: string[] };

export const PRIVACY_TITLE = "Privacy notice";
export const TERMS_TITLE = "Terms of use";

export const privacyNotice = (f: LegalFacts): Section[] => [
  {
    heading: "Who we are",
    lines: [`${SITE} is run by Regal Pines, a Singapore company.`, f.company, "Our data protection officer reads privacy@regal-pines.com."],
  },
  {
    heading: "When you browse",
    lines: [
      `You do not need an account to read ${SITE}.`,
      "Our host keeps standard request logs, such as IP addresses.",
      `We can see them for up to ${f.hostLogs}.`,
      // Signed by the PO, 28 Dec 2026: shares are counted too, in the same release as the counting. Was
      // "We count how often each page is viewed. We do not record who viewed it." (signed by the PO, 20 Dec 2026).
      "We count how often each page is viewed and shared. We do not record who did either.",
    ],
  },
  {
    heading: "When you write to us",
    lines: [
      "You can write to support@termsrank.com about a reading.",
      "We keep your email to answer you and fix readings.",
      `We keep emails for ${f.keepEmails}.`,
      "Our email runs on Google Workspace.",
    ],
  },
  {
    heading: "If you make an account",
    lines: [
      "You make an account with your email and a password.",
      "We email you once to confirm your address.",
      // Signed by the PO, 27 Dec 2026: the email when we raise your free readings, and later packs.
      "We email you when we add readings to your account.",
      "Your password is stored only in a scrambled form.",
      "Signing in sets cookies that keep you signed in.",
      "We record which documents you add, with the date.",
      // Signed by the PO, 27 Dec 2026: the scrambled email that keeps the free readings from restarting. The first and
      // last lines signed with PR 155: a paste keeps the paster's, never moving the document.
      "Documents you add or paste keep your scrambled email.",
      "It stops free readings restarting with a new account.",
      "It cannot be turned back into your email.",
      "We can only match it to the same email later.",
      "We delete it two years after the document was added.",
      // Signed by the PO, 28 Dec 2026.
      "Deleting your account deletes readings only you can see.",
      "We still keep the scrambled email for its two years.",
      "If you paste a document's text, we keep it.",
      // Signed by the PO, 22 Dec 2026.
      "We keep whether you ticked 18 or over, and when.",
      // Signed by the PO, 23 Dec 2026: the email when a reading you added goes live after a wait.
      "If you ask, we email you when a reading you added goes live.",
      "We keep whether you asked, and when. Each of those emails has a link to stop them.",
      `We delete an account after ${f.keepAccounts} without a sign in.`,
    ],
  },
  {
    heading: "The documents we read",
    lines: [
      "We read companies' public terms and privacy policies.",
      "We keep a copy of the text of each one.",
      "It shows what the page said when we read it.",
      "When a page changes, we keep the earlier copy too.",
      `We delete copies ${f.keepCopies} after a reading stops showing.`,
      "An AI model, Claude, made by Anthropic, reads each document.",
    ],
  },
  // PENDING the PO's signature (29 Dec 2026): we never train AI on your data. Walk the talk: the first of our own eight
  // points, which our own reader would look for in any privacy notice.
  {
    heading: "Training on your data",
    lines: [
      "We never use your data to train AI models.",
      "That includes text you paste and emails you send.",
      "Anthropic may not train on anything we send it.",
    ],
  },
  {
    heading: "Who handles data for us",
    lines: [
      "Vercel hosts the site.",
      "Supabase stores our records and accounts.",
      "Anthropic reads the documents we rank.",
      "Google runs our email.",
      // Resend's region sets only where mail is sent from; its own Data Residency page says it stores data in the
      // United States. Signed by the PO, 20 Dec 2026. Replaces "Resend sends our account emails, from Japan."
      "Resend sends our account emails from Japan.",
      "It stores them in the United States.",
      "Vercel, Anthropic and Resend are in the United States.",
      "Our database is in Singapore.",
      // Signed by the PO, 21 Dec 2026: what Supabase does beyond our own database.
      "Supabase may handle its logs in other countries.",
      "Supabase lists the companies it uses.",
      "Google may keep our email in many countries.",
    ],
  },
  // PENDING the PO's signature (29 Dec 2026): no sale, no ads, no tracking, no profile. "We use no" binds what comes
  // next: any analytics, pixel or session replay tool needs these lines changed first, in the same release. Request
  // logs are not profiles; they are covered under "When you browse".
  {
    heading: "What we never do",
    lines: [
      "We never sell your data.",
      "We never share it with advertisers or data brokers.",
      "We use no ads, ad tools or tracking tools.",
      "We build no profile of you from what you view.",
    ],
  },
  {
    heading: "Your rights",
    lines: [
      "You can ask what personal data we hold about you.",
      "You can ask us to correct it.",
      "You can ask us to close your account.",
      // Signed by the PO, 22 Dec 2026: the account page now deletes an account.
      "You can also delete it yourself in Your account.",
      "Write to privacy@regal-pines.com.",
      "We reply within 30 days.",
      "You can also complain to Singapore's PDPC.",
    ],
  },
  { heading: "Changes", lines: ["We date each change to this notice."] },
];

export const termsOfUse = (f: LegalFacts): Section[] => [
  {
    heading: "About these terms",
    lines: ["These terms cover your use of termsrank.com.", `${SITE} is run by Regal Pines, a Singapore company.`, "By using the site, you accept these terms."],
  },
  {
    heading: `What ${SITE} does`,
    lines: [
      `${SITE} reads companies' public terms and privacy policies.`,
      "Anthropic's Claude reads each one under our published method.",
      "Each reading quotes the words it rests on.",
      "Each reading shows the date we made it.",
    ],
  },
  {
    heading: "What a reading is",
    lines: [
      "A reading is our opinion on the quoted text.",
      "Scores follow our method, shown on the method page.",
      "A reading is not legal advice.",
      // Signed by the PO, 27 Dec 2026 (the voice sweep).
      "Readings use AI, and we can make mistakes.",
      "A company can change its document after we read it.",
      // Signed by the PO, 29 Dec 2026: the dated record, stated in advance.
      "A reading covers the text as it was that day.",
      "Read the document itself before you rely on it.",
    ],
  },
  // PENDING the PO's signature (29 Dec 2026): we never train AI on your data or content, as in the privacy notice.
  {
    heading: "Training on your data",
    lines: [
      "We never train AI on your data or content.",
      "That includes text you paste and emails you send.",
      "Anthropic may not train on anything we send it.",
    ],
  },
  {
    heading: "If we got something wrong",
    lines: [
      "Companies and readers can write to support@termsrank.com.",
      "Tell us which reading and what it gets wrong.",
      "We check the document and correct the reading if needed.",
    ],
  },
  {
    heading: "Using the site",
    lines: [
      "You may read, link to and share our pages.",
      `Please name ${SITE} when you quote a reading.`,
      "Do not copy the site in bulk.",
      "Do not overload or attack the site.",
      "Do not try to get past sign in.",
    ],
  },
  {
    heading: "Quotes from documents",
    lines: ["Quotes belong to the companies that wrote them.", "We quote short passages to review and comment on them."],
  },
  {
    heading: "Accounts",
    lines: [
      "Keep your password to yourself.",
      "Paste only a document's own public text.",
      "We may close an account that breaks these terms.",
    ],
  },
  {
    heading: "Our liability",
    lines: [
      "The site is free and provided as it is.",
      "We are not liable for decisions based on a reading.",
      "This does not limit liability for death or personal injury.",
      "Nor does it limit liability for fraud.",
      "Nor does it take away rights the law gives you.",
    ],
  },
  // Signed by the PO, 22 Dec 2026: only a change that cuts your rights waits 30 days.
  {
    heading: "Changes to these terms",
    lines: [
      "We post every change here first.",
      "A change that cuts your rights applies 30 days later.",
      "Other changes apply when we post them.",
      "The date at the top shows the latest change.",
    ],
  },
  { heading: "Law and disputes", lines: ["Singapore law governs these terms.", "Singapore courts can hear any dispute.", "You may also bring a claim where you live."] },
  { heading: "Contact", lines: ["Questions about these terms: support@termsrank.com.", f.company] },
];
