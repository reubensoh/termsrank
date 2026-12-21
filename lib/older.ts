import { busyNow } from "./busy";
import { leftOut } from "./left-out";

// Documents read under an older prompt, to read again from the text we hold after the questions change. Never one that
// is not finished, never a tester's text waiting for an admin, never Telegram (counsel: never re-read).
export type OlderRow = { id: string; url: string; status: string; prompt_version: string | null; awaiting_check: boolean; reading_started_at?: string | null };

export const READ_OLDER_AT_ONCE = 6;

export const olderReadings = <T extends OlderRow>(docs: T[], version: string) =>
  docs.filter((d) => d.status === "done" && d.prompt_version !== version && !d.awaiting_check && !leftOut(d.url) && !busyNow(d));
