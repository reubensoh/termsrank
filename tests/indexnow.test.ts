import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// IndexNow (the PO, 29 Dec 2026, cleared with conditions the same day). Made up companies only; nothing leaves the test.
vi.mock("@/lib/supabase/server", () => ({ serverClient: () => ({}), publicClient: () => ({}) }));

const { indexNowKey, indexNowOn, retryAfterMs, syncIndexNow, syncSoon, INDEXNOW_ENDPOINT, KEY_PATH, ONCE_PER_MS } = await import("@/lib/indexnow");

const BASE = "https://termsrank.com";
const KEY = "0a1b2c3d4e5f60718293a4b5c6d7e8f9";
const ENV = { VERCEL_ENV: "production", INDEXNOW_KEY: KEY };
const NOW = Date.parse("2026-12-29T03:00:00Z");
const PAGES = ["", "/method", "/mission", "/not-read", "/privacy", "/terms"].map((p) => `${BASE}${p}`);

type Sent = { url: string; mark: string; sent_at: string };
const row = (company: string, more: Record<string, unknown> = {}) => ({
  id: company,
  slug: company.toLowerCase(),
  url: `https://${company.toLowerCase()}.example/terms`,
  replaces: null,
  company,
  title: "Terms",
  doc_type: "terms",
  industry: "Samples",
  service_kind: "consumer",
  read_at: "2026-12-10T00:00:00Z",
  effective_on: null,
  parent: null,
  applies_to: null,
  clarity_measures: null,
  prompt_version: "v",
  kind: null,
  points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "C" })),
  ...more,
});

// A database that keeps the two IndexNow tables in memory and serves the league and documents it is given.
function fakeDb(league: ReturnType<typeof row>[], sent: Sent[] = [], docs: { slug: string; industry: string }[] = [], pause: string | null = null) {
  const state = { sent: [...sent], pause, upserts: 0 };
  const documents = {
    select: () => documents,
    eq: () => documents,
    order: async () => ({ data: league, error: null }),
    in: async (_c: string, slugs: string[]) => ({ data: docs.filter((d) => slugs.includes(d.slug)) }),
  };
  const sentTable = {
    select: async () => ({ data: state.sent, error: null }),
    upsert: async (rows: Sent[]) => {
      state.upserts++;
      for (const r of rows) state.sent = [...state.sent.filter((s) => s.url !== r.url), r];
      return { error: null };
    },
    delete: () => ({ in: async (_c: string, urls: string[]) => ((state.sent = state.sent.filter((s) => !urls.includes(s.url))), { error: null }) }),
  };
  const pauseTable = {
    select: () => ({ maybeSingle: async () => ({ data: state.pause ? { until: state.pause } : null }) }),
    upsert: async (r: { until: string }) => ((state.pause = r.until), { error: null }),
  };
  const db = { from: (t: string) => (t === "documents" ? documents : t === "indexnow_sent" ? sentTable : pauseTable) };
  return { db: db as never, state };
}

function fakeFetch(...replies: (number | Error | { status: number; retryAfter: string })[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const get = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (r instanceof Error) throw r;
    const status = typeof r === "number" ? r : r.status;
    const retry = typeof r === "number" ? null : r.retryAfter;
    return new Response(null, { status, headers: retry ? { "retry-after": retry } : {} });
  });
  return { get: get as unknown as typeof fetch, calls };
}
const opts = (get: typeof fetch, more: object = {}) => ({ env: ENV, get, now: NOW, base: BASE, wait: async () => {}, ...more });
const body = (c: { init: RequestInit }) => JSON.parse(String(c.init.body));
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("IndexNow", () => {
  it("sends nothing without a valid key, or anywhere but the live site", async () => {
    expect(indexNowKey({})).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: "short" })).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: "has space in it" })).toBeNull();
    expect(indexNowKey({ INDEXNOW_KEY: KEY })).toBe(KEY);
    expect(indexNowOn({ VERCEL_ENV: "preview", INDEXNOW_KEY: KEY })).toBe(false);
    expect(indexNowOn({ VERCEL_ENV: "production" })).toBe(false);
    const { db } = fakeDb([row("Alpha")]);
    const f = fakeFetch(200);
    for (const env of [{}, { VERCEL_ENV: "preview", INDEXNOW_KEY: KEY }, { VERCEL_ENV: "production" }]) {
      expect(await syncIndexNow(db, opts(f.get, { env }))).toEqual({ off: true });
    }
    expect(f.calls).toHaveLength(0);
  });

  it("sends only our host, key, key file and page addresses, to api.indexnow.org only", async () => {
    const { db } = fakeDb([row("Alpha")]);
    const f = fakeFetch(200);
    await syncIndexNow(db, opts(f.get));
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(INDEXNOW_ENDPOINT);
    expect(INDEXNOW_ENDPOINT).toBe("https://api.indexnow.org/indexnow");
    expect(f.calls[0].init.method).toBe("POST");
    expect(Object.keys(body(f.calls[0])).sort()).toEqual(["host", "key", "keyLocation", "urlList"]);
    expect(body(f.calls[0])).toMatchObject({ host: "termsrank.com", key: KEY, keyLocation: `${BASE}${KEY_PATH}` });
    // No cookie, no account, nothing about a visitor: the only header says what the body is.
    expect(f.calls[0].init.headers).toEqual({ "content-type": "application/json; charset=utf-8" });
  });

  it("names only the pages search engines may index: never Gambling, Adult, held or unranked", async () => {
    const { db, state } = fakeDb([
      row("Alpha"),
      row("Bets", { industry: "Gambling" }),
      row("Grown", { industry: "Adult" }),
      row("Kept", { industry: "Held" }),
      row("Extra", { kind: "other", points: Array.from({ length: 8 }, (_, i) => ({ n: i + 1, label: "U" })) }),
    ]);
    const f = fakeFetch(200);
    expect(await syncIndexNow(db, opts(f.get))).toEqual({ sent: 7 });
    expect(body(f.calls[0]).urlList).toEqual([...PAGES, `${BASE}/d/alpha`]);
    expect(state.sent.map((s) => s.url).sort()).toEqual([...PAGES, `${BASE}/d/alpha`].sort());
  });

  it("sends nothing when nothing changed, and only the page whose reading or score changed", async () => {
    const first = fakeDb([row("Alpha"), row("Beta")]);
    await syncIndexNow(first.db, opts(fakeFetch(200).get));
    const was = first.state.sent.map((s) => ({ ...s, sent_at: ago(ONCE_PER_MS + 1) }));

    const same = fakeDb([row("Alpha"), row("Beta")], was);
    const f1 = fakeFetch(200);
    expect(await syncIndexNow(same.db, opts(f1.get))).toEqual({ sent: 0 });
    expect(f1.calls).toHaveLength(0);

    const changed = fakeDb([row("Alpha", { read_at: "2026-12-28T00:00:00Z" }), row("Beta")], was);
    const f2 = fakeFetch(200);
    await syncIndexNow(changed.db, opts(f2.get));
    expect(body(f2.calls[0]).urlList).toEqual([`${BASE}/d/alpha`]);
  });

  it("says when a page leaves public view, then forgets it", async () => {
    const was = [{ url: `${BASE}/d/gone`, mark: "x", sent_at: ago(ONCE_PER_MS + 1) }, ...PAGES.map((url) => ({ url, mark: "page", sent_at: ago(ONCE_PER_MS + 1) }))];
    const { db, state } = fakeDb([], was);
    const f = fakeFetch(202);
    await syncIndexNow(db, opts(f.get));
    expect(body(f.calls[0]).urlList).toEqual([`${BASE}/d/gone`]);
    expect(state.sent.some((s) => s.url.endsWith("/d/gone"))).toBe(false);
  });

  it("sends one leaving ping for a page that moved to Gambling, and none for a Gambling page we never sent", async () => {
    const was = [
      { url: `${BASE}/d/bets`, mark: "x", sent_at: ago(ONCE_PER_MS + 1) },
      ...PAGES.map((url) => ({ url, mark: "page", sent_at: ago(ONCE_PER_MS + 1) })),
    ];
    const moved = fakeDb([row("Bets", { industry: "Gambling" })], was);
    const f = fakeFetch(200);
    expect(await syncIndexNow(moved.db, opts(f.get))).toEqual({ sent: 1 });
    expect(body(f.calls[0]).urlList).toEqual([`${BASE}/d/bets`]);
    expect(moved.state.sent.some((s) => s.url.endsWith("/d/bets"))).toBe(false);
    // Once forgotten, never again.
    const later = fakeFetch(200);
    expect(await syncIndexNow(moved.db, opts(later.get, { now: NOW + ONCE_PER_MS + 1 }))).toEqual({ sent: 0 });
    expect(later.calls).toHaveLength(0);

    const never = fakeDb([row("Wager", { industry: "Gambling" }), row("Grown", { industry: "Adult" })], PAGES.map((url) => ({ url, mark: "page", sent_at: ago(ONCE_PER_MS + 1) })));
    const g = fakeFetch(200);
    expect(await syncIndexNow(never.db, opts(g.get))).toEqual({ sent: 0 });
    expect(g.calls).toHaveLength(0);
  });

  it("sends each address at most once in ten minutes", async () => {
    const was = [{ url: `${BASE}/d/alpha`, mark: "old", sent_at: ago(5 * 60_000) }, ...PAGES.map((url) => ({ url, mark: "page", sent_at: ago(5 * 60_000) }))];
    const { db } = fakeDb([row("Alpha")], was);
    const f = fakeFetch(200);
    expect(await syncIndexNow(db, opts(f.get))).toEqual({ sent: 0 });
    expect(f.calls).toHaveLength(0);
    expect(ONCE_PER_MS).toBe(10 * 60_000);
  });

  it("drops the batch on a 429, waits as long as it asks, and never retries it", async () => {
    const { db, state } = fakeDb([row("Alpha")]);
    const f = fakeFetch({ status: 429, retryAfter: "120" });
    expect(await syncIndexNow(db, opts(f.get))).toEqual({ sent: 0, status: 429 });
    expect(f.calls).toHaveLength(1);
    expect(state.sent).toEqual([]);
    expect(state.pause).toBe(new Date(NOW + 120_000).toISOString());
    // Within the pause, nothing is asked at all.
    const again = fakeFetch(200);
    expect(await syncIndexNow(db, opts(again.get, { now: NOW + 60_000 }))).toEqual({ paused: true });
    expect(again.calls).toHaveLength(0);
    expect(retryAfterMs("Tue, 29 Dec 2026 03:05:00 GMT", NOW)).toBe(5 * 60_000);
    expect(retryAfterMs(null, NOW)).toBe(60 * 60_000);
  });

  it("retries once only, after a fault or no answer, and never after a refusal", async () => {
    for (const [replies, calls] of [
      [[503, 200], 2],
      [[new Error("timeout"), 200], 2],
      [[503, 503], 2],
      [[400], 1],
      [[403], 1],
    ] as const) {
      const { db } = fakeDb([row("Alpha")]);
      const f = fakeFetch(...replies);
      await syncIndexNow(db, opts(f.get));
      expect(f.calls).toHaveLength(calls);
    }
  });

  it("marks nothing as sent after a failure, so the next run tries again", async () => {
    const { db, state } = fakeDb([row("Alpha")]);
    await syncIndexNow(db, opts(fakeFetch(500, 500).get));
    expect(state.sent).toEqual([]);
  });

  it("logs only the status code", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { db } = fakeDb([row("Alpha")]);
    await syncIndexNow(db, opts(fakeFetch(200).get));
    expect(log.mock.calls).toEqual([["indexnow", 200]]);
    log.mockRestore();
  });

  it("puts changes made at once into as few runs as it can", async () => {
    let runs = 0;
    let release!: () => void;
    const slow = () => new Promise<void>((r) => ((release = r), runs++));
    const a = syncSoon(slow);
    const b = syncSoon(slow);
    const c = syncSoon(slow);
    expect(runs).toBe(1);
    release();
    await new Promise((r) => setTimeout(r, 0));
    release();
    await Promise.all([a, b, c]);
    expect(runs).toBe(2);
  });

  it("serves the key file from the setting, and no file without one", async () => {
    const { GET } = await import("@/app/indexnow-key.txt/route");
    vi.stubEnv("INDEXNOW_KEY", KEY);
    const res = GET();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(KEY);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    vi.stubEnv("INDEXNOW_KEY", "");
    expect(GET().status).toBe(404);
    vi.unstubAllEnvs();
    expect(KEY_PATH).toBe("/indexnow-key.txt");
  });

  it("hears of every change to what the public sees, and runs each night", () => {
    const actions = readFileSync("app/actions.ts", "utf8");
    for (const name of ["publishDoc", "comparePasted", "setIndustry", "showAnyway", "removeDoc", "setFacts"]) {
      const body = actions.slice(actions.indexOf(`export async function ${name}(`)).split(/\nexport async function /)[0];
      expect(body, name).toContain("await pingSearch();");
    }
    expect(readFileSync("lib/run-reading.ts", "utf8")).toContain("await pingSearch();");
    expect(readFileSync("app/api/change-check/route.ts", "utf8")).toContain("await syncIndexNow().catch(() => null)");
  });

  it("keeps no key in the repository, and nothing about a person in its tables", () => {
    const sql = readFileSync("supabase/migrations/20261229030000_indexnow.sql", "utf8");
    expect(sql).toContain("alter table public.indexnow_sent enable row level security;");
    expect(sql).toContain("alter table public.indexnow_pause enable row level security;");
    expect(sql).toContain("revoke all on public.indexnow_sent from anon, authenticated;");
    expect(sql).not.toMatch(/\b(user_id|member_key|email|ip_address|account_id)\b/i);
    for (const f of ["lib/indexnow.ts", "app/indexnow-key.txt/route.ts"]) expect(readFileSync(f, "utf8")).not.toMatch(/INDEXNOW_KEY\s*=\s*["'][A-Za-z0-9-]{8,}/);
  });
});
