"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, ViewTransition } from "react";
import { READING_BOX as W, MENU_CLOSE } from "@/lib/copy";
import type { Box, BoxItem } from "@/lib/my-reading";
import { readingName } from "@/lib/reading-name";

// While a member's reading runs, its status sits in the corner of every other page (a bar on phones), so they can
// carry on browsing (the PO, 29 Dec 2026). It asks our own server every 15 seconds, only while a reading runs, the
// tab is in view and the member is on another page, and stops after 30 minutes with one last look (29 Dec 2026).
export const POLL_MS = 15_000;
export const POLL_CAP_MS = 30 * 60_000;
// A reading page says it has opened, so a reading the layout hasn't seen yet still reaches the box.
export const READING_OPENED = "termsrank:reading-opened";
// Several readings stack up the side, newest at the bottom, at most this many so the page stays in view
// (the PO, 30 Dec 2026). A phone shows only the newest, as a bar, with how many more are running.
export const STACK = 3;

async function fetchBox(): Promise<Box | undefined> {
  try {
    const res = await fetch("/api/my-reading", { cache: "no-store" });
    return ((await res.json()) as { box: Box }).box;
  } catch {
    return undefined; // a missed check is tried again next time
  }
}

const keyOf = (item: BoxItem) => `${item.slug}|${item.state}`;
const running = (items: BoxItem[]) => items.filter((item) => item.state === "reading").length;

export function ReadingBox({ initial }: { initial: Box }) {
  const [box, setBox] = useState<Box>(initial);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState("");
  const [from, setFrom] = useState<Box>(initial);
  const path = usePathname();

  // The layout works the box out again on every full render, so a new reading shows.
  if (initial !== from) {
    setFrom(initial);
    setBox(initial);
  }
  const items = box?.items ?? [];
  const onItsPage = (item: BoxItem) => path === `/d/${item.slug}`;
  // Seeing the document's page counts as seeing how it ended, so that box doesn't follow them after.
  const seen = items.filter((item) => item.state !== "reading" && onItsPage(item) && !closed.has(keyOf(item)));
  if (seen.length) setClosed(new Set([...closed, ...seen.map(keyOf)]));
  // The page a reading is on already shows it, so its box stays out of the stack there.
  const visible = items.filter((item) => !onItsPage(item) && !closed.has(keyOf(item)));
  const shown = visible.slice(0, STACK);

  // One answer from the server; a change from reading is said aloud.
  const take = (next: Box | undefined) => {
    if (next === undefined) return;
    setBox((was) => {
      for (const item of next?.items ?? []) {
        const before = was?.items.find((w) => w.slug === item.slug);
        const say = item.state === "ready" ? W.spoken : item.state === "check" ? W.spokenCheck : null;
        if (before?.state === "reading" && say) setSaid(say(item.address));
      }
      return next;
    });
  };

  // A reading page that opens asks once, whatever the layout knew.
  useEffect(() => {
    const opened = () => void fetchBox().then(take);
    window.addEventListener(READING_OPENED, opened);
    return () => window.removeEventListener(READING_OPENED, opened);
  }, []);

  const polling = running(visible) > 0;
  useEffect(() => {
    if (!polling) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    const startedAt = Date.now();
    const tick = async () => {
      timer = undefined;
      if (stop || document.visibilityState !== "visible") return;
      inFlight = true;
      const next = await fetchBox();
      inFlight = false;
      if (stop) return;
      // At the cap, one last look: readings that still say reading close rather than go stale.
      if (Date.now() - startedAt > POLL_CAP_MS) {
        const done = next?.items.filter((item) => item.state !== "reading") ?? [];
        take(done.length ? { items: done } : null);
        return;
      }
      take(next);
      if (next === undefined || (next && running(next.items) > 0)) timer = setTimeout(tick, POLL_MS);
    };
    // Nothing is asked while the tab is out of view; coming back asks at once.
    const back = () => {
      if (document.visibilityState === "visible" && !timer && !inFlight && !stop) void tick();
    };
    timer = setTimeout(tick, POLL_MS);
    document.addEventListener("visibilitychange", back);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [polling]);

  // Readings past the stack still say they are running: under the newest box on a computer, and on a phone (which
  // shows the newest only) counting every other one.
  const pastStack = running(visible.slice(STACK));
  const pastNewest = running(visible.slice(1));
  return (
    <>
      <p className="vh" aria-live="polite">
        {said}
      </p>
      {shown.length > 0 && (
        <div className="reading-stack">
          {shown.map((item, i) => {
            const words = W[item.state];
            return (
              <ViewTransition key={keyOf(item)} name={readingName(item.slug)} share="morph" default="none">
                <aside className="reading-box" aria-label={words.title}>
                  <div className="rb-text">
                    <strong>{words.title}</strong>
                    <span className="rb-site">{item.address}</span>
                    {"line" in words && <span className="rb-line">{words.line}</span>}
                    {i === 0 && pastStack > 0 && <span className="rb-line rb-wide">{W.more(pastStack)}</span>}
                    {i === 0 && pastNewest > 0 && <span className="rb-more">{W.more(pastNewest)}</span>}
                  </div>
                  {/* The reading screen's moving bar, so the box shows something is happening (the PO, 30 Dec 2026). */}
                  {item.state === "reading" && <div className="pulse rb-pulse" aria-hidden="true" />}
                  <div className="rb-actions">
                    {"link" in words && <Link href={`/d/${item.slug}`}>{words.link}</Link>}
                    <button type="button" className="link" onClick={() => setClosed(new Set([...closed, keyOf(item)]))}>
                      {MENU_CLOSE}
                    </button>
                  </div>
                </aside>
              </ViewTransition>
            );
          })}
        </div>
      )}
    </>
  );
}
