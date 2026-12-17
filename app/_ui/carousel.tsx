"use client";

import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";

// One row of cards that scrolls sideways. Touch and trackpads scroll it natively; a mouse can drag it.
// A drag never opens the card under the pointer.
export function Carousel({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, moved: false, x: 0, left: 0 });

  function down(e: PointerEvent) {
    if (e.pointerType !== "mouse" || e.button !== 0 || !row.current) return;
    drag.current = { down: true, moved: false, x: e.clientX, left: row.current.scrollLeft };
  }
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d.down || !row.current) return;
    const by = e.clientX - d.x;
    if (!d.moved && Math.abs(by) < 6) return;
    if (!d.moved) {
      d.moved = true;
      row.current.setPointerCapture(e.pointerId);
      row.current.dataset.dragging = "true";
    }
    row.current.scrollLeft = d.left - by;
  }
  function up() {
    drag.current.down = false;
    if (row.current) delete row.current.dataset.dragging;
  }
  function click(e: MouseEvent) {
    if (!drag.current.moved) return;
    e.preventDefault();
    e.stopPropagation();
    drag.current.moved = false;
  }

  return (
    <div
      ref={row}
      className="carousel"
      role="region"
      aria-label={label}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={click}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}
