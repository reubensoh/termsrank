"use client";

import { useRef, useState, type ReactNode } from "react";
import { makeDrag } from "@/lib/drag";
import { CAROUSEL_TURN } from "@/lib/copy";

// One row of cards that scrolls sideways. Touch and trackpads scroll it natively; a mouse can drag it.
// A drag never opens the card under the pointer.
export function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [drag] = useState(makeDrag);
  // Arrows for a mouse, like the industry section's (the site walkthrough, 28 Dec 2026). Touch scrolls natively.
  const step = (dir: 1 | -1) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <>
      <div
        ref={row}
        className="carousel"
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
        {children}
      </div>
      <p className="turn carousel-turn">
        <button type="button" aria-label={`${label}: ${CAROUSEL_TURN.back}`} onClick={() => step(-1)}>
          ←
        </button>
        <button type="button" aria-label={`${label}: ${CAROUSEL_TURN.on}`} onClick={() => step(1)}>
          →
        </button>
      </p>
    </>
  );
}
