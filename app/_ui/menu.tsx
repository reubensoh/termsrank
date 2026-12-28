"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MENU, MENU_CLOSE } from "@/lib/copy";

// The masthead links behind one button on a phone (the PO, 28 Dec 2026). A word, not a three-line icon: the design
// system draws no icons beyond the marks (the CMO, 28 Dec 2026). On a wide screen the button hides and the links show.
// The menu closes on a new page, on Escape and on a tap anywhere outside it, and Escape gives the focus back to the
// button. Open, the button says "Close" (29 Dec 2026).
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
    const away = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && !document.getElementById("site-nav")?.contains(t) && !document.getElementById("menu-button")?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", away);
    };
  }, [open]);
  return (
    <>
      <button id="menu-button" type="button" className="menu-button" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
        {open ? MENU_CLOSE : MENU}
      </button>
      <nav id="site-nav" className={open ? "open" : undefined}>
        {children}
      </nav>
    </>
  );
}
