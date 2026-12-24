import { SYSTEM } from "./instructions";

// The candidate slot for the admin trial page. To try new instructions, give them a new version name and put their
// text here. When nothing new is being tried, the candidate is the live instructions, so a trial reads with what the
// site uses now.
//
// event-9 (candidate, the PO, 24 Dec 2026): four labels split between readings of the same text, because the rules had
// no answer for what the documents said. The candidate is the live text with sentences added and none removed, so every
// live rule still stands:
// - question 5: a promise that changes reducing your rights need your explicit consent counts as notice with a period,
//   and never lowers what the notice earns; the question is about the terms as a whole, not one feature's own terms;
// - question 2: deletion after the person leaves that is left to the company's option or discretion is R, as in
//   question 4, but a plain "may delete" or "reserves the right to delete" is not R on its own;
// - question 3: sharing only to stop fraud, cheating or abuse is not sharing for others' own purposes; data the
//   document says is aggregate or anonymised is not the person's data, but data keyed to a person, account, device,
//   hashed email or advertising ID is;
// - question 8: notice means notice before a closure takes effect; a no-refund clause on closing counts as keeping
//   money, except the fees for the rest of a fixed term the person chose, when the company closes for the person's own
//   serious or material breach after notice; closing for the person's insolvency, where they may also close for the
//   company's, is not R on its own, but closing for any or no reason is R even when both sides may do it;
// - every finding opens with what the clause that sets the label says.
// Live readings are unchanged until a switch-over makes this text SYSTEM.
export const NEXT_VERSION: string = "event-9";

// Each addition goes in right after a sentence of the live text. Each anchor must be found exactly once, or the build
// fails, so a change to the live text can never drop an addition without anyone seeing.
export const EVENT_9_ADDITIONS: readonly { after: string; add: string }[] = [
  {
    after: "N: says it will tell people about material changes, with no period.",
    add: " A promise that changes which reduce the person's rights will not apply without their explicit consent counts, for those changes, as notice with a stated period. On its own it earns CC at most. It never lowers what the notice earns, and an R ground elsewhere in this rule still makes it R. The finding names the promise in the document's own words, and says so if the company decides which changes reduce rights.",
  },
  {
    after: "Any wider exception, such as changes the company calls urgent, or for an emergency, harm or risk, makes it R. Either way, the finding names the exception in the document's own words.",
    add: " This question is about changes to the terms as a whole. A notice rule for one feature's own terms, fees or availability is not an exception to notice of changes to the terms, unless the document says it is, and the finding names it.",
  },
  {
    after: "or keeps data after deletion beyond a stated legal need, other than a narrow item as in CC. The finding names any such item.",
    add: " Words that leave deletion after the person leaves to the company's option or discretion, such as \"at our option\" or \"at our discretion\", are R, as in question 4. A plain \"may delete\" or \"reserves the right to delete\" is not R on its own. The finding quotes the words.",
  },
  {
    after: "Running, securing and fixing the service is not tracking, nor are profiles used only to stop fraud or abuse.",
    add: " Sharing only to stop fraud, cheating or abuse, such as telling others that an account was banned for it, is not sharing for others' own purposes. The finding names who receives it.",
  },
  {
    after: "N: says it collects usage data for analytics or improvement with no stated limit, and nothing either way on profiles or ads; or says it shares with providers or affiliates, and nothing either way on sale or advertising.",
    add: " Data the document says is aggregate, anonymised or de-identified is not the person's data on this question. Keeping it, using it or sharing it for other purposes is N, and using it only to improve the service is CC. It is R if the document lets that data be identified again, or shares data at the level of the person. Data keyed to a person, account, device, hashed email or advertising ID is the person's data, whatever the document calls it. The finding quotes the document's own words on the form of the data, and names who may receive it. Other uses on this question are judged as above, and the lower label wins.",
  },
  {
    after: "The finding gives the reasons for closing in the document's own words, and says whether the person can get their data out.",
    add: " On closing, notice means notice before the closure takes effect: a closure that takes effect on the notice itself is without notice. Closing because the person becomes insolvent, where the person may also close for the company's insolvency, does not make it R on its own. Closing for any or no reason is R even when both sides may do it. A no-refund clause that applies when the company closes the account counts as keeping money. Keeping the fees for the rest of a fixed term the person chose, when the company closes for the person's own serious or material breach after notice, is not beyond fees for time used. Keeping them for any other closure is. The finding says which closures keep money.",
  },
  {
    after: "Give any figure, period, fee or place in the document's own words.",
    add: " The first sentence says what the clause that sets the label says. Anything else comes after it.",
  },
];

export function withAdditions(text: string, additions: readonly { after: string; add: string }[]): string {
  let out = text;
  for (const { after, add } of additions) {
    const at = out.indexOf(after);
    if (at < 0 || out.indexOf(after, at + 1) >= 0) throw new Error(`event-9: the anchor must appear once: ${after.slice(0, 60)}`);
    out = out.slice(0, at + after.length) + add + out.slice(at + after.length);
  }
  return out;
}

export const SYSTEM_NEXT: string = withAdditions(SYSTEM, EVENT_9_ADDITIONS);
