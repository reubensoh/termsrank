"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { makeDrag } from "@/lib/drag";

export type DenyCard = { id: string; brand: string; kind: string; why: string; url: string; paste: string | null };
type Words = { tap: string; open: string; paste: string };

// The pages that denied us, as cards in one sideways row (the PO and Grace, 24 Dec 2026). A card's front names the brand
// and the document; a tap flips it over to say why, with the paste link and the page (the PO, 24 Dec 2026: those two
// only). A tap on the back, away from its links, or Escape, flips it again. Both faces sit in one card of fixed shape,
// so a flip never changes its size, and both are in the page from the start, so the back's links work before the script
// runs. The face turned away is inert: no tab stop, nothing read aloud. The flip is still for anyone who asks their
// device for less motion.
export function DenyCards({ label, cards, words }: { label: string; cards: DenyCard[]; words: Words }) {
  const row = useRef<HTMLDivElement>(null);
  const [drag] = useState(makeDrag);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const turn = (id: string, to: boolean, focus: boolean) => {
    setOpen((was) => ({ ...was, [id]: to }));
    // A keyboard stays on the same card: the face now showing takes focus once it is no longer inert.
    if (focus)
      requestAnimationFrame(() => {
        const face = document.getElementById(`deny-${id}-${to ? "back" : "front"}`);
        (to ? face?.querySelector<HTMLElement>("a") : face)?.focus();
      });
  };
  const back = (id: string) => (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a")) return;
    turn(id, false, false);
  };
  const escape = (id: string) => (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    turn(id, false, true);
  };

  return (
    <div
      ref={row}
      className="deny-row"
      role="region"
      aria-label={label}
      tabIndex={0}
      onPointerDown={(e) => drag.down(e, row.current)}
      onPointerMove={(e) => drag.move(e, row.current)}
      onPointerUp={() => drag.up(row.current)}
      onPointerCancel={() => drag.up(row.current)}
      onClickCapture={(e) => {
        if (!drag.swallows(e)) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {cards.map((c) => (
        <div key={c.id} className="deny-card" data-open={open[c.id] ? "" : undefined}>
          <div className="deny-flip">
            <button
              type="button"
              id={`deny-${c.id}-front`}
              className="deny-front"
              inert={!!open[c.id]}
              onClick={(e) => turn(c.id, true, e.detail === 0)}
            >
              <b>{c.brand}</b>
              <span>{c.kind}</span>
              <i>{words.tap}</i>
            </button>
            <div id={`deny-${c.id}-back`} className="deny-back" inert={!open[c.id]} onClick={back(c.id)} onKeyDown={escape(c.id)}>
              <p className="who">
                {c.brand}, {c.kind}
              </p>
              <p className="why">{c.why}</p>
              <p className="acts">
                {c.paste && (
                  <Link href={c.paste} className="deny-paste">
                    {words.paste}
                  </Link>
                )}
                {/* The page itself, to open and copy from (the PO, 23 Dec 2026). */}
                <a href={c.url} target="_blank" rel="noopener nofollow">
                  {words.open}
                </a>
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
