// The mission page (the PO, 25 Dec 2026, settled with the CMO). A spoken word piece, not a legal text: it is kept
// apart from lib/copy.ts because the 10 word sentence guide does not apply to it (the PO). No dashes, British
// spelling, and none of the banned words still apply. Change a word only with the PO's yes.
export const MISSION = {
  title: "Why TermsRank exists",
  // Laid out like the method page (the PO, 26 Dec 2026): a line of the text itself heads each row, in the margin
  // column, and the rest follows in the reading column. No words added, none moved out of order.
  before: [
    "We believe that the least we owe each other, in any agreement, is clarity.",
    "Terms and conditions have long been something we scroll past, tick a box and hope for the best. But as we enter a world where data is increasingly valuable, we think it's time to give those terms the attention they deserve.",
    "We asked ourselves: What would we want to know before handing over our data?",
    "Will it be used to train AI models? How long will it be kept? Who else gets to see it, and under what circumstances? These aren't unreasonable questions. And even when the answer seems obvious, we believe it deserves to be written down. What may be implicit to a human is not necessarily so to a machine.",
    "That's why we built TermsRank.",
    "We read, assess and rank terms and privacy policies against a consistent set of criteria, making the important bits easier to find, understand and compare. We look at what companies actually put in writing, and what that means to you.",
    "To be clear, we're not here to pass judgement on how companies choose to do business. If a company sells your data, shares it with advertisers or uses it to train its AI models, that's a commercial decision. We'll reflect that in our score, but our concern is that you know about it. Transparency doesn't mean everyone has to agree with the deal. It means everyone gets to make an informed choice.",
    "And we also believe in giving credit where it's due. Companies that go the extra mile to make their terms clear, specific and accessible deserve to be recognised for it. We'd love to see more of that.",
    "We're at a remarkable point in time. We now have the tools to read, understand and make sense of agreements at a scale that was previously unimaginable. There is little excuse to carry forward decades of ambiguity simply because that's how things have always been done.",
  ],
  // "happy to be corrected" links to the support address, as on the method page (the CMO's build note).
  open: { lead: "Our own readings begin with AI, and we're transparent about its limitations and whether a human has reviewed them. Our methodology is open, our criteria apply equally to everyone, and we're ", link: "happy to be corrected", end: "." },
  mission: { lead: "Ultimately, our mission is a simple one: ", bold: "to make transparency the norm in every agreement, for the benefit of both humans and the machines acting on their behalf." },
  close: "Better terms are possible. Let's make them the default.",
} as const;

export const SUPPORT = "support@termsrank.com";
