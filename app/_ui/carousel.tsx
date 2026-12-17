"use client";

import { useRef, useState, type ReactNode } from "react";
import { makeDrag } from "@/lib/drag";

// One row of cards that scrolls sideways. Touch and trackpads scroll it natively; a mouse can drag it.
// A drag never opens the card under the pointer.
export function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [drag] = useState(makeDrag);
  return (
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
  );
}
