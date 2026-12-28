import { inBackground } from "./archive-copy";
import { isSignedInOnly } from "./industries";
import { leagueFrom, queryLeague } from "./league";
import { PUBLIC_PAGES } from "./public-pages";
import { shareOf } from "./share";
import { siteUrl } from "./site-url";
import { serverClient } from "./supabase/server";

// IndexNow (the PO, 29 Dec 2026, cleared with conditions the same day): we tell search engines which of our public
// pages are new, changed or gone, so a reading is found soon after it goes up, and a page that leaves public view drops
// out of search soon after. Bing, Yandex, Naver, Seznam and others share what one of them is told.
//
// What we send, and only this: our host, our key, where the key file is, and our own page addresses. Nothing about any
// visitor or account, and only to api.indexnow.org. The pages are the sitemap's, narrowed to those search engines may
// index (shareOf), so never Gambling or Adult, a held or unfinished document, or one waiting for our check. The key
// sits in the INDEXNOW_KEY setting on Vercel, never in this repository; with no key, nothing is sent.
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const KEY_PATH = "/indexnow-key.txt";
export const ONCE_PER_MS = 10 * 60_000; // each address at most once in ten minutes
const TIMEOUT_MS = 5_000;
const MOST_URLS = 10_000; // the protocol's limit for one request
const DEFAULT_PAUSE_MS = 60 * 60_000; // a 429 with no usable Retry-After

// The key, if it is a valid one: 8 to 128 letters, digits or dashes.
export function indexNowKey(env: Record<string, string | undefined> = process.env) {
  const key = env.INDEXNOW_KEY?.trim();
  return key && /^[A-Za-z0-9-]{8,128}$/.test(key) ? key : null;
}

// Only the live site speaks for termsrank.com: previews and local runs never send.
export function indexNowOn(env: Record<string, string | undefined> = process.env) {
  return env.VERCEL_ENV === "production" && !!indexNowKey(env);
}

type Db = Pick<ReturnType<typeof serverClient>, "from">;

// Every page search engines may index now, each with a mark that changes when the page materially changes: a new
// reading, or a new score. A public page keeps one mark.
export async function indexablePages(db: Db, base = siteUrl()) {
  const pages = new Map<string, string>(PUBLIC_PAGES.map((p) => [`${base}${p === "/" ? "" : p}`, "page"]));
  const { data, error } = await queryLeague(db as ReturnType<typeof serverClient>);
  if (error) throw error;
  const { docs, upcoming } = leagueFrom(data ?? [], false);
  for (const d of [...docs, ...upcoming]) {
    const share = shareOf({ ...d, status: "done", awaiting_check: false });
    if (share) pages.set(`${base}/d/${d.slug}`, `${share.value}|${d.read_at}`);
  }
  return pages;
}

// How long a 429 asks us to wait: seconds, or an HTTP date.
export function retryAfterMs(value: string | null, now: number) {
  if (!value) return DEFAULT_PAUSE_MS;
  if (/^\d+$/.test(value.trim())) return Number(value.trim()) * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? DEFAULT_PAUSE_MS : Math.max(0, at - now);
}

type Sent = { url: string; mark: string; sent_at: string };
type Opts = { env?: Record<string, string | undefined>; get?: typeof fetch; now?: number; base?: string; wait?: (ms: number) => Promise<void> };

// Compares what search engines may index now with what we last told them, and sends the difference in one request.
// A short time limit, at most one retry, and a 429 drops the batch and pauses us for as long as it asks. Only the status
// code is logged.
export async function syncIndexNow(db: Db = serverClient(), opts: Opts = {}) {
  const env = opts.env ?? process.env;
  if (!indexNowOn(env)) return { off: true as const };
  const key = indexNowKey(env)!;
  const now = opts.now ?? Date.now();
  const base = opts.base ?? siteUrl(env);

  const { data: pause } = await db.from("indexnow_pause").select("until").maybeSingle();
  if (pause && Date.parse(pause.until) > now) return { paused: true as const };

  const pages = await indexablePages(db, base);
  const { data: sentRows, error } = await db.from("indexnow_sent").select("url, mark, sent_at");
  if (error) throw error;
  const sent = new Map((sentRows as Sent[] | null ?? []).map((s) => [s.url, s]));
  const recent = (s: Sent | undefined) => !!s && now - Date.parse(s.sent_at) < ONCE_PER_MS;

  // New or changed pages, and pages no longer in public view. One sent in the last ten minutes waits for the next run.
  const going = [...pages].filter(([url, mark]) => sent.get(url)?.mark !== mark && !recent(sent.get(url)));
  let leaving = [...sent.values()].filter((s) => !pages.has(s.url) && !recent(s));
  // A page that left because it is now Gambling or Adult is never sent, even to say it has gone: we forget it quietly.
  const quiet = await signedInOnlyNow(db, leaving.map((s) => s.url), base);
  if (quiet.length) {
    await db.from("indexnow_sent").delete().in("url", quiet);
    leaving = leaving.filter((s) => !quiet.includes(s.url));
  }
  const urlList = [...going.map(([url]) => url), ...leaving.map((s) => s.url)].slice(0, MOST_URLS);
  if (!urlList.length) return { sent: 0 };

  const status = await post({ host: new URL(base).host, key, keyLocation: `${base}${KEY_PATH}`, urlList }, opts);
  console.log("indexnow", status.code);
  if (status.code === 200 || status.code === 202) {
    const at = new Date(now).toISOString();
    const told = new Set(urlList);
    const rows = going.filter(([url]) => told.has(url)).map(([url, mark]) => ({ url, mark, sent_at: at }));
    if (rows.length) await db.from("indexnow_sent").upsert(rows, { onConflict: "url" });
    const gone = leaving.filter((s) => told.has(s.url)).map((s) => s.url);
    if (gone.length) await db.from("indexnow_sent").delete().in("url", gone);
    return { sent: urlList.length };
  }
  if (status.code === 429) {
    const until = new Date(now + retryAfterMs(status.retryAfter, now)).toISOString();
    await db.from("indexnow_pause").upsert({ id: true, until }, { onConflict: "id" });
  }
  // Anything else is dropped. Nothing is marked as sent, so the next run tries again.
  return { sent: 0, status: status.code };
}

// Addresses of our document pages whose document is now Gambling or Adult.
async function signedInOnlyNow(db: Db, urls: string[], base: string) {
  const prefix = `${base}/d/`;
  const slugs = urls.filter((u) => u.startsWith(prefix)).map((u) => u.slice(prefix.length));
  if (!slugs.length) return [];
  const { data } = await db.from("documents").select("slug, industry").in("slug", slugs);
  return (data ?? []).filter((d: { industry: string | null }) => isSignedInOnly(d.industry)).map((d: { slug: string }) => `${prefix}${d.slug}`);
}

type Body = { host: string; key: string; keyLocation: string; urlList: string[] };

// One request, and one retry only if the first failed to arrive or the service had a fault (5xx). Never a retry after
// a 4xx, and never after a 429.
async function post(body: Body, opts: Opts) {
  const get = opts.get ?? fetch;
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let last = { code: 0, retryAfter: null as string | null };
  for (let tries = 0; tries < 2; tries++) {
    if (tries) await wait(1_000);
    try {
      const res = await get(INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      last = { code: res.status, retryAfter: res.headers.get("retry-after") };
      if (res.status < 500) return last;
    } catch {
      last = { code: 0, retryAfter: null };
    }
  }
  return last;
}

// After the reply, never in the way: what an admin or a reading changed goes to search engines once the page is sent.
// Several changes at once (a batch of readings) share one run, and a change during a run gets one more run after it,
// so the addresses go in as few requests as we can. A failure is logged by its kind only, and the nightly run sends
// whatever was missed.
let running: Promise<void> | null = null;
let again = false;

export function syncSoon(sync: () => Promise<unknown> = () => syncIndexNow()) {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await sync().catch((e) => console.error("indexnow failed", e instanceof Error ? e.name : "error"));
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

export function pingSearch() {
  if (!indexNowOn()) return Promise.resolve();
  return inBackground(() => syncSoon());
}
