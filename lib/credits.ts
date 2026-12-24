// Matching readings used to the readings a person has (the PO, 25 Dec 2026: groundwork for payments).
// A person has their free readings, which never end, and any credits (a pack, a supporter's year, a paste reward),
// which may end. Each reading used, in the order they were made, takes from the grant that ends soonest among those
// still open when it was made; the free readings go last. So a credit that ends unused never takes a later reading,
// and nobody loses readings to the order they bought them in. Readings left are what remains in grants still open.

export type Credit = { amount: number; expiresAt: string | null; createdAt: string };

type Grant = { left: number; ends: number; made: number };

const endOf = (iso: string | null) => (iso === null ? Infinity : Date.parse(iso));

export function readingsLeft(free: number, credits: Credit[], used: string[], now: Date = new Date()): number {
  const grants: Grant[] = [
    { left: Math.max(0, free), ends: Infinity, made: -Infinity },
    ...credits.map((c) => ({ left: c.amount, ends: endOf(c.expiresAt), made: Date.parse(c.createdAt) })),
  ];
  // Soonest end first; among equal ends, the older grant first.
  grants.sort((a, b) => a.ends - b.ends || a.made - b.made);
  for (const at of used.map((u) => Date.parse(u)).sort((a, b) => a - b)) {
    const grant = grants.find((g) => g.left > 0 && g.ends > at);
    if (grant) grant.left -= 1;
  }
  const t = now.getTime();
  return grants.reduce((sum, g) => (g.ends > t ? sum + g.left : sum), 0);
}
