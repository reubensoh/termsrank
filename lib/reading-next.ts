import { SYSTEM } from "./instructions";

// The candidate slot for the admin trial page. To try new instructions, give them a new version name and put their
// text here. When nothing new is being tried, the candidate is the live instructions, so a trial reads with what the
// site uses now.
//
// event-10 (candidate, the PO, 24 Dec 2026): two sentences added to question 6, none removed, after the event-9 live
// run read Anthropic's commercial terms as C, without the affiliate clause that caps them at CC:
// - when a clause on assigning the company's rights sets the cap, one of the two quotes is that clause, and the finding
//   names it;
// - using the person's content in the company's own advertising, beyond promoting the person's own content, is R,
//   unless the person opts in. A name, trademark or logo is not the person's content on this question (counsel, 24 Dec
//   2026): naming a business customer is not advertising with its content.
// Live readings are unchanged until a switch-over makes this text SYSTEM.
export const NEXT_VERSION: string = "event-10";

// Each addition goes in right after a sentence of the live text. Each anchor must be found exactly once, or the build
// fails, so a change to the live text can never drop an addition without anyone seeing.
export const NEXT_ADDITIONS: readonly { after: string; add: string }[] = [
  {
    after: "or rights to use content for any purpose.",
    add: " Using the person's content in the company's own advertising, beyond promoting the person's own content, is R, unless the person opts in. A name, trademark or logo is not the person's content on this question.",
  },
  {
    after: "A clause letting it assign its rights to its affiliates or group in general makes it CC at most, and the finding names it.",
    add: " When a clause on assigning the company's rights sets the cap on this question, one of the two quotes is that clause, and the finding names it.",
  },
];

export function withAdditions(text: string, additions: readonly { after: string; add: string }[]): string {
  let out = text;
  for (const { after, add } of additions) {
    const at = out.indexOf(after);
    if (at < 0 || out.indexOf(after, at + 1) >= 0) throw new Error(`the anchor must appear once: ${after.slice(0, 60)}`);
    out = out.slice(0, at + after.length) + add + out.slice(at + after.length);
  }
  return out;
}

export const SYSTEM_NEXT: string = withAdditions(SYSTEM, NEXT_ADDITIONS);
