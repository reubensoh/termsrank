import { SYSTEM } from "./instructions";
import { PROMPT_VERSION } from "./versions";

// The candidate slot for the admin trial page. To try new instructions, give them a new version name and put their
// text here. When nothing new is being tried, the candidate is the live instructions, so a trial reads with what the
// site uses now. event-9 was tried here as sentences added to event-8 with an anchor each; to try more sentences the
// same way, see that pattern in the history of this file (24 Dec 2026).
export const NEXT_VERSION: string = PROMPT_VERSION;
export const SYSTEM_NEXT: string = SYSTEM;
