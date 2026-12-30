"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { READING_BOX as W, MENU_CLOSE } from "@/lib/copy";
import type { Box } from "@/lib/my-reading";

// While a member's reading runs, its status sits in the corner of every other page (a bar on phones), so they can
// carry on browsing (the PO, 29 Dec 2026). It asks our own server every 15 seconds, only while the reading runs, the
// tab is in view and the member is on another page, and stops after 30 minutes with one last look (29 Dec 2026).
export const POLL_MS = 15_000;
export const POLL_CAP_MS = 30 * 60_000;
// A reading page says it has opened, so a reading the layout hasn't seen yet still reaches the box.
export const READING_OPENED = "termsrank:reading-opened";

async function fetchBox(): Promise<Box | undefined> {
  try {
    const res = await fetch("/api/my-reading", { cache: "no-store" });
    return ((await res.json()) as { box: Box }).box;
  } catch {
    return undefined; // a missed check is tried again next time
  }
}

export function ReadingBox({ initial }: { initial: Box }) {
  const [box, setBox] = useState<Box>(initial);
  const [closed, setClosed] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [from, setFrom] = useState<Box>(initial);
  const path = usePathname();

  // The layout works the box out again on every full render, so a new reading shows.
  if (initial !== from) {
    setFrom(initial);
    setBox(initial);
  }
  // Seeing the document's page counts as seeing how it ended, so the box doesn't follow them after.
  const key = box ? `${box.slug}|${box.state}` : null;
  const onItsPage = !!box && path === `/d/${box.slug}`;
  if (box && key && box.state !== "reading" && onItsPage && closed !== key) setClosed(key);

  // One answer from the server; a change from reading is said aloud.
  const take = (next: Box | undefined) => {
    if (next === undefined) return;
    setBox((was) => {
      if (was?.state === "reading" && next && next.slug === was.slug && next.state !== "reading") {
        const say = next.state === "ready" ? W.spoken : next.state === "check" ? W.spokenCheck : null;
        if (say) setSaid(say(next.address));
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

  const polling = box?.state === "reading" && !onItsPage;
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
      // At the cap, one last look: if it still says reading, the box closes rather than go stale.
      if (Date.now() - startedAt > POLL_CAP_MS) {
        take(next?.state === "reading" ? null : next);
        return;
      }
      take(next);
      if (next === undefined || next?.state === "reading") timer = setTimeout(tick, POLL_MS);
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

  const hidden = !box || onItsPage || closed === key;
  const words = box ? W[box.state] : null;
  return (
    <>
      <p className="vh" aria-live="polite">
        {said}
      </p>
      {!hidden && words && (
        <aside className="reading-box" aria-label={words.title}>
          <div className="rb-text">
            <strong>{words.title}</strong>
            <span className="rb-site">{box.address}</span>
            {"line" in words && <span className="rb-line">{words.line}</span>}
            {box.more > 0 && <span className="rb-line">{W.more(box.more)}</span>}
          </div>
          {/* The reading screen's moving bar, so the box shows something is happening (the PO, 30 Dec 2026). */}
          {box.state === "reading" && <div className="pulse rb-pulse" aria-hidden="true" />}
          <div className="rb-actions">
            {"link" in words && <Link href={`/d/${box.slug}`}>{words.link}</Link>}
            <button type="button" className="link" onClick={() => setClosed(key)}>
              {MENU_CLOSE}
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
