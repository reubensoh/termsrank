import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readingsLeft } from "@/lib/credits";

// Made up dates and people only.
const now = new Date("2027-03-01T00:00:00Z");
const credit = (amount: number, createdAt: string, expiresAt: string | null = null) => ({ amount, createdAt, expiresAt });

describe("matching readings used to the readings a person has", () => {
  it("without credits, is the free readings less those used, never below none", () => {
    expect(readingsLeft(3, [], [], now)).toBe(3);
    expect(readingsLeft(3, [], ["2027-01-01T00:00:00Z"], now)).toBe(2);
    expect(readingsLeft(3, [], ["2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z", "2027-01-03T00:00:00Z", "2027-01-04T00:00:00Z"], now)).toBe(0);
    expect(readingsLeft(0, [], [], now)).toBe(0);
  });

  it("adds a credit that has not ended", () => {
    expect(readingsLeft(3, [credit(10, "2027-02-01T00:00:00Z", "2028-02-01T00:00:00Z")], [], now)).toBe(13);
  });

  it("uses the credit that ends soonest first, so the free readings, which never end, go last", () => {
    // Two readings in February take from the pack, not the free readings.
    const left = readingsLeft(3, [credit(10, "2027-02-01T00:00:00Z", "2027-02-28T00:00:00Z")], ["2027-02-10T00:00:00Z", "2027-02-11T00:00:00Z"], now);
    // The pack has ended with 8 unused; the 3 free readings are all still there.
    expect(left).toBe(3);
  });

  it("never lets an ended credit take a reading made after it ended", () => {
    const left = readingsLeft(3, [credit(10, "2027-01-01T00:00:00Z", "2027-01-31T00:00:00Z")], ["2027-02-10T00:00:00Z"], now);
    expect(left).toBe(2);
  });

  it("among credits that end on the same day, takes from the older one first", () => {
    const ends = "2027-06-01T00:00:00Z";
    const left = readingsLeft(0, [credit(1, "2027-01-02T00:00:00Z", ends), credit(1, "2027-01-01T00:00:00Z", ends)], ["2027-01-05T00:00:00Z"], now);
    expect(left).toBe(1);
  });

  it("takes readings in the order they were made, whatever order they are given in", () => {
    const credits = [credit(1, "2027-01-01T00:00:00Z", "2027-01-15T00:00:00Z")];
    const used = ["2027-01-20T00:00:00Z", "2027-01-10T00:00:00Z"];
    // The 10 January reading takes the credit before it ends; the 20 January reading takes a free one.
    expect(readingsLeft(3, credits, used, now)).toBe(2);
    expect(readingsLeft(3, credits, [...used].reverse(), now)).toBe(2);
  });

  it("counts a credit that never ends like the free readings, after the ones that end", () => {
    const left = readingsLeft(1, [credit(2, "2027-01-01T00:00:00Z"), credit(2, "2027-01-01T00:00:00Z", "2027-12-31T00:00:00Z")], ["2027-02-01T00:00:00Z"], now);
    expect(left).toBe(4);
  });
});

describe("the credits table", () => {
  const sql = readFileSync("supabase/migrations/20261225030000_reading_credits.sql", "utf8");

  it("is closed to the public and readable by the server only", () => {
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("revoke all on public.reading_credits from anon, authenticated");
    expect(sql).toContain("'reading_credits is open to the public'");
    expect(sql).not.toMatch(/create policy/i);
  });

  it("starts empty, so nobody's number of readings changes, and one payment can never give readings twice", () => {
    expect(sql).not.toMatch(/insert into/i);
    expect(sql).toContain("payment_ref text unique");
    expect(sql).toContain("check (amount between 1 and 1000)");
  });

  it("keeps a payment's row when its account is deleted, without the link to the person", () => {
    expect(sql).toContain("user_id uuid references auth.users (id) on delete set null");
    expect(sql).not.toMatch(/on delete cascade/);
  });
});

describe("the readings left and the limit the database checks", async () => {
  const { freeReadingsLeft, readingsLimit } = await import("@/lib/allowance");
  // A fake database: made up rows only.
  const rows: Record<string, unknown[]> = { reading_credits: [], documents: [] };
  const db = {
    rpc: async () => ({ data: (rows.documents as { created_at: string }[]).map((d) => d.created_at) }),
    from: (table: string) => {
      const result = () => ({ data: rows[table], count: rows[table].length });
      const q = {
        select: () => q,
        eq: () => q,
        or: () => q,
        maybeSingle: async () => ({ data: null }),
        then: (done: (r: unknown) => unknown) => Promise.resolve(result()).then(done),
      };
      return q;
    },
  };
  const person = { id: "p1", isAdmin: false };

  it("without credits, give the free readings as before", async () => {
    rows.reading_credits = [];
    rows.documents = [{ created_at: "2027-01-01T00:00:00Z" }];
    expect(await freeReadingsLeft(db as never, person)).toBe(2);
    expect(await readingsLimit(db as never, person)).toBe(3);
  });

  it("with a credit, add it to both, so the database lets the person read until it is used", async () => {
    rows.reading_credits = [{ amount: 10, expires_at: "2099-01-01T00:00:00Z", created_at: "2027-01-01T00:00:00Z" }];
    rows.documents = [{ created_at: "2027-01-02T00:00:00Z" }];
    expect(await freeReadingsLeft(db as never, person)).toBe(12);
    // One used plus twelve left.
    expect(await readingsLimit(db as never, person)).toBe(13);
  });

  it("have no limit for admins", async () => {
    expect(await freeReadingsLeft(db as never, { id: "a1", isAdmin: true })).toBeNull();
    expect(await readingsLimit(db as never, { id: "a1", isAdmin: true })).toBeNull();
  });
});

describe("a refunded credit", async () => {
  const { endsAt } = await import("@/lib/allowance");
  it("ends when it was refunded, if that is sooner, so its unused readings go and those used stay used", () => {
    expect(endsAt(null, null)).toBeNull();
    expect(endsAt("2028-01-01T00:00:00Z", null)).toBe("2028-01-01T00:00:00Z");
    expect(endsAt("2028-01-01T00:00:00Z", "2027-02-01T00:00:00Z")).toBe("2027-02-01T00:00:00Z");
    expect(endsAt(null, "2027-02-01T00:00:00Z")).toBe("2027-02-01T00:00:00Z");
    expect(endsAt("2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z")).toBe("2027-01-01T00:00:00Z");
    // Ten bought, two used, then refunded: the free readings are left, the pack is gone.
    const ends = endsAt("2028-01-01T00:00:00Z", "2027-02-01T00:00:00Z");
    expect(readingsLeft(3, [{ amount: 10, createdAt: "2027-01-01T00:00:00Z", expiresAt: ends }], ["2027-01-10T00:00:00Z", "2027-01-11T00:00:00Z"], now)).toBe(3);
  });
});
