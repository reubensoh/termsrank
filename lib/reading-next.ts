import { SYSTEM } from "./instructions";
import { PROMPT_VERSION } from "./versions";

// The candidate slot for the admin trial page. To try new instructions, give them a new version name and put their
// text here. When nothing new is being tried, the candidate is the live instructions, so a trial reads with what the
// site uses now. To try added sentences with an anchor each, as for event-9 and event-10, see the history of this file.
export const NEXT_VERSION: string = PROMPT_VERSION;
export const SYSTEM_NEXT: string = SYSTEM;
