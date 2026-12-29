"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { READING_BOX as W, MENU_CLOSE } from "@/lib/copy";
import type { Box } from "@/lib/my-reading";

// While a member's reading runs, its status sits in the corner of every other page (a bar on phones), so they can
// carry on browsing (the PO, 29 Dec 2026). It asks our own server every 15 seconds, only while the reading runs and
// the tab is in view, and stops for good after 30 minutes.
export const POLL_MS = 15_000;
export const POLL_CAP_MS = 30 * 60_000;

export function ReadingBox({ initial }: { initial: Box }) {
  const [box, setBox] = useState<Box>(initial);
  const [closed, setClosed] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [from, setFrom] = useState<Box>(initial);
  const started = useRef(0);
  const path = usePathname();

  // The layout works the box out again on every full render (after adding a link, say), so a new reading shows.
  if (initial !== from) {
    setFrom(initial);
    setBox(initial);
  }
  // Seeing the document's page counts as seeing "ready" or "couldn't read", so the box doesn't follow them after.
  const key = box ? `${box.slug}|${box.state}` : null;
  if (box && key && box.state !== "reading" && path === `/d/${box.slug}` && closed !== key) setClosed(key);

  const running = box?.state === "reading";
  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    started.current = Date.now();
    const tick = async () => {
      if (Date.now() - started.current > POLL_CAP_MS) return;
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/my-reading", { cache: "no-store" });
          const next = ((await res.json()) as { box: Box }).box;
          setBox((was) => {
            if (was && next?.state === "ready" && next.slug === was.slug) setSaid(W.spoken(next.address));
            return next;
          });
          if (next?.state !== "reading") return;
        } catch {
          // A missed check is tried again next time.
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    // While the tab is out of view, the timer runs on but nothing is asked.
    timer = setTimeout(tick, POLL_MS);
    return () => clearTimeout(timer);
  }, [running]);

  // Hidden on the document's own page, which already shows how it's going, and once closed.
  const hidden = !box || path === `/d/${box.slug}` || closed === key;
  const words = box ? W[box.state] : null;
  return (
    <>
      <p className="sr-only" aria-live="polite">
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
