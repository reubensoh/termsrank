"use client";

import { Children, useState, type ReactNode } from "react";
import { NEXT_INDUSTRIES, PREVIOUS_INDUSTRIES } from "@/lib/copy";

// The industry tables, a page at a time: six on a wide screen, one on a phone (the PO, 28 Dec 2026). The arrows sit
// under the tables on every screen, like the carousels'. Both counts are drawn from the first render, so a phone never
// shows six before it shows one: CSS picks which set of items and arrows to show.
export const WIDE = 6;
const NARROW = "(max-width: 820px)";

export function IndustryPages({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const [wide, setWide] = useState(0); // first item of the wide page
  const [one, setOne] = useState(0); // the one item on a phone
  const narrow = () => typeof window !== "undefined" && window.matchMedia(NARROW).matches;
  const step = (dir: 1 | -1) => {
    if (narrow()) setOne((n) => Math.min(items.length - 1, Math.max(0, n + dir)));
    else setWide((n) => Math.min(Math.max(0, items.length - 1), Math.max(0, n + dir * WIDE)));
  };
  const arrows = (atStart: boolean, atEnd: boolean, which: string) =>
    items.length > 1 && (
      <p className={`turn pager-turn ${which}`}>
        <Arrow off={atStart} label={PREVIOUS_INDUSTRIES} onClick={() => step(-1)} glyph="←" />
        <Arrow off={atEnd} label={NEXT_INDUSTRIES} onClick={() => step(1)} glyph="→" />
      </p>
    );
  return (
    <>
      <div className="minis pager">
        {items.map((item, n) => (
          <div key={n} className={[n >= wide && n < wide + WIDE ? "w" : "", n === one ? "n" : ""].join(" ").trim() || undefined}>
            {item}
          </div>
        ))}
      </div>
      {items.length > WIDE && arrows(wide === 0, wide + WIDE >= items.length, "for-wide")}
      {arrows(one === 0, one >= items.length - 1, "for-narrow")}
    </>
  );
}

// At either end an arrow stays in its place, greyed and not pressable.
const Arrow = ({ off, label, onClick, glyph }: { off: boolean; label: string; onClick: () => void; glyph: string }) =>
  off ? (
    <span aria-hidden="true">{glyph}</span>
  ) : (
    <button type="button" aria-label={label} onClick={onClick}>
      {glyph}
    </button>
  );
