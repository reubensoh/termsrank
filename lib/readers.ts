import { MODEL } from "./versions";

// The AIs an admin may try on the trial page (the PO, 24 Dec 2026): to learn which reads best for what it costs,
// and not to rely on one maker. Each is read with the same instructions and the same schema. Prices are list prices
// in US dollars per million tokens, input then output, to compare costs on the page; the bill is what counts. Text
// written to the cache costs 1.25 times input, and text read from it a twentieth (Anthropic's list, 25 Dec 2026).
// Only Anthropic's models for now: another maker needs its own client, a key the PO sets, and the PO's yes first.
export type Reader = { model: string; name: string; maker: "anthropic"; price: { input: number; output: number; cacheWrite: number; cacheRead: number } };

export const READERS: readonly Reader[] = [
  { model: "claude-opus-5-5", name: "Claude Opus 5.5", maker: "anthropic", price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 } },
  { model: "claude-opus-5-6", name: "Claude Opus 5.6", maker: "anthropic", price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 } },
  { model: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", maker: "anthropic", price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 } },
];

// The reader the site uses now. A trial saved before readers could be chosen was read by it.
export const LIVE_READER = MODEL;

export const readerOf = (model: string | null | undefined): Reader | null => READERS.find((r) => r.model === (model || LIVE_READER)) ?? null;

export const readerName = (model: string | null | undefined) => readerOf(model)?.name ?? (model || LIVE_READER);

// What a reading cost at list price, in US dollars; null when the price is not on the list.
// Input is the text not read from the cache: the cached text is counted and priced apart.
export function costOf(model: string | null | undefined, input: number, output: number, cacheWrite = 0, cacheRead = 0): number | null {
  const r = readerOf(model);
  return r ? (input * r.price.input + output * r.price.output + cacheWrite * r.price.cacheWrite + cacheRead * r.price.cacheRead) / 1_000_000 : null;
}
