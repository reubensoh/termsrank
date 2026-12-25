import { textHash } from "./repeats";
import type { serverClient } from "./supabase/server";

// Every AI reading is kept, and none is written over (the PO, 25 Dec 2026): the record if a company disputes a label.
// The quotes the check dropped stay in this table only, never on a page, in an export or in a post (counsel, 25 Dec).
export type DrawRole = "first" | "second" | "third" | "trial";
export type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};
type Read = { points: unknown[]; said?: unknown[]; dropped?: unknown[]; usage: Usage };

// The four token counts as kept in the logs: text read from the cache is billed apart from the rest.
export const tokens = (u: Usage) => ({
  input_tokens: u.input_tokens ?? 0,
  output_tokens: u.output_tokens ?? 0,
  cache_write_tokens: u.cache_creation_input_tokens ?? 0,
  cache_read_tokens: u.cache_read_input_tokens ?? 0,
});

export function drawRow(
  documentId: string,
  read: Read,
  at: { role: DrawRole; why?: "first" | "again" | "change"; model: string; promptVersion: string; text: unknown },
) {
  return {
    document_id: documentId,
    role: at.role,
    why: at.why ?? null,
    model: at.model,
    prompt_version: at.promptVersion,
    text_hash: typeof at.text === "string" ? textHash(at.text) : null,
    points: read.points,
    said: read.said ?? [],
    dropped: read.dropped ?? [],
    ...tokens(read.usage),
  };
}

// A failure to keep the reading is logged, and is no failed reading: the reading shown is still in the points.
export async function keepDraw(db: ReturnType<typeof serverClient>, row: ReturnType<typeof drawRow>) {
  try {
    const { error } = await db.from("reading_draws").insert(row);
    if (error) console.error("keeping the reading failed", error.message);
  } catch (e) {
    console.error("keeping the reading failed", e);
  }
}
