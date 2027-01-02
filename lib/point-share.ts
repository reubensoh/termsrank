import { createHash } from "node:crypto";
import { onDisputeHold, pointOf, publicReading } from "./public-reading";

// One point of a reading, when it may have its own address and picture (the PO, 2 Jan 2027), with the key that
// names its picture: a new label, quote, check or reading makes a new picture, so apps that keep old previews fetch
// it fresh.
export async function sharedPoint(slug: string, n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 8) return null;
  const r = await publicReading(slug);
  if (!r) return { reading: null, point: null, key: null };
  const point = pointOf(r, n);
  if (!point || (await onDisputeHold(r.doc.id))) return { reading: r, point: null, key: null };
  const key = createHash("sha256")
    .update([point.label, point.quote.text, r.doc.read_at, r.doc.checked_at ?? ""].join("\n"))
    .digest("hex")
    .slice(0, 12);
  return { reading: r, point, key };
}
