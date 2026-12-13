import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { isPrivate } from "./address";

export const BOT = "TermsRankBot";
export const AGENT = `${BOT}/1.0 (reads public terms pages once; Supabase Builder Day project)`;

export class PrivateAddress extends Error {}

// Resolves the name at the moment of connecting and refuses a private address there, so the address checked is the
// address used. A name that changes between our first check and the connection cannot reach inside.
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, found) => {
    const list = (found ?? []) as LookupAddress[];
    if (err) return callback(err, "", 0);
    if (!list.length || list.some((a) => isPrivate(a.address))) return callback(new PrivateAddress(hostname), "", 0);
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export type Got = {
  status: number;
  header: (name: string) => string | null;
  text: (maxBytes: number) => Promise<string>;
  discard: () => void;
};

function decoded(res: IncomingMessage) {
  const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
  if (enc === "gzip" || enc === "x-gzip") return res.pipe(createGunzip());
  if (enc === "deflate") return res.pipe(createInflate());
  if (enc === "br") return res.pipe(createBrotliDecompress());
  return res;
}

// One GET over https. Never follows a redirect: the caller checks each new address first.
export function get(url: URL, opts: { accept: string; signal: AbortSignal }): Promise<Got> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      { method: "GET", headers: { "user-agent": AGENT, accept: opts.accept, "accept-encoding": "gzip, deflate, br" }, lookup: safeLookup, signal: opts.signal },
      (res) => {
        const header = (name: string) => {
          const v = res.headers[name.toLowerCase()];
          return v == null ? null : Array.isArray(v) ? v.join(", ") : String(v);
        };
        resolve({
          status: res.statusCode ?? 0,
          header,
          discard: () => res.destroy(),
          // Reads at most maxBytes, then stops the download.
          text: (maxBytes) =>
            new Promise((done, fail) => {
              const body = decoded(res);
              const parts: Buffer[] = [];
              let size = 0;
              body.on("data", (chunk: Buffer) => {
                parts.push(chunk);
                size += chunk.length;
                if (size >= maxBytes) {
                  res.destroy();
                  done(Buffer.concat(parts).subarray(0, maxBytes).toString("utf8"));
                }
              });
              body.on("end", () => done(Buffer.concat(parts).toString("utf8")));
              body.on("error", fail);
              res.on("error", fail);
            }),
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}
