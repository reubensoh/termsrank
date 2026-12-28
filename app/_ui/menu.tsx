"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MENU } from "@/lib/copy";

// The masthead links behind one button on a phone (the PO, 28 Dec 2026). A word, not a three-line icon: the design
// system draws no icons beyond the marks (the CMO, 28 Dec 2026). On a wide screen the button hides and the links show.
// The menu closes on a new page and on Escape, and Escape gives the focus back to the button.
export function Menu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [shownOn, setShownOn] = useState(path);
  if (shownOn !== path) {
    setShownOn(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      document.getElementById("menu-button")?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <>
      <button id="menu-button" type="button" className="menu-button" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
        {MENU}
      </button>
      <nav id="site-nav" className={open ? "open" : undefined}>
        {children}
      </nav>
    </>
  );
}
