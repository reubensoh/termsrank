"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { makeDrag } from "@/lib/drag";

export type DenyCard = { id: string; brand: string; kind: string; why: string; url: string; paste: string | null };
type Words = { tap: string; open: string; back: string; paste: string };

// The pages that denied us, as cards in one sideways row (the PO and Grace, 24 Dec 2026). A card's front names the brand
// and the document; a tap turns it to say why, with the page and the paste link. Both faces are in the page from the
// start, the back hidden, so its links work before the script runs. Nothing animates: the card simply turns.
export function DenyCards({ label, cards, words }: { label: string; cards: DenyCard[]; words: Words }) {
  const row = useRef<HTMLDivElement>(null);
  const [drag] = useState(makeDrag);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // After a turn, the face now showing takes focus, so a keyboard stays on the same card.
  const [moved, setMoved] = useState<string | null>(null);
  useEffect(() => {
    if (moved) document.getElementById(moved)?.focus();
  }, [moved]);
  const turn = (id: string, to: boolean) => {
    setOpen((was) => ({ ...was, [id]: to }));
    setMoved(`deny-${id}-${to ? "back" : "front"}`);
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
        <div key={c.id} className="deny-card">
          <button type="button" id={`deny-${c.id}-front`} className="deny-front" hidden={!!open[c.id]} onClick={() => turn(c.id, true)}>
            <b>{c.brand}</b>
            <span>{c.kind}</span>
            <i>{words.tap}</i>
          </button>
          <div id={`deny-${c.id}-back`} className="deny-back" hidden={!open[c.id]} tabIndex={-1}>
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
              <button type="button" onClick={() => turn(c.id, false)}>
                {words.back}
              </button>
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
