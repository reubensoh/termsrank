// Dragging a sideways row with a mouse. Kept apart from the component so the rules can be tested.
export type Row = { scrollLeft: number; dataset: Record<string, string | undefined>; setPointerCapture(id: number): void };
type Press = { pointerType: string; button: number; clientX: number };
type Move = { buttons: number; clientX: number; pointerId: number };
export const THRESHOLD = 6; // a smaller move is still a click

export function makeDrag() {
  let pressed = false;
  let moved = false;
  let x = 0;
  let left = 0;
  const up = (row: Row | null) => {
    pressed = false;
    if (row) delete row.dataset.dragging;
  };
  return {
    // Any new press, by touch or mouse, forgets the last drag.
    down(e: Press, row: Row | null) {
      up(row);
      moved = false;
      if (e.pointerType !== "mouse" || e.button !== 0 || !row) return;
      pressed = true;
      x = e.clientX;
      left = row.scrollLeft;
    },
    move(e: Move, row: Row | null) {
      if (!pressed || !row) return;
      // The button was let go outside the row.
      if (!(e.buttons & 1)) return up(row);
      const by = e.clientX - x;
      if (!moved && Math.abs(by) < THRESHOLD) return;
      if (!moved) {
        moved = true;
        row.setPointerCapture(e.pointerId);
        row.dataset.dragging = "true";
      }
      row.scrollLeft = left - by;
    },
    up,
    // True when a click is the end of a drag, and must not open a card. A keyboard press (detail 0) always opens.
    swallows(e: { detail: number }) {
      const was = moved;
      moved = false;
      return was && e.detail !== 0;
    },
  };
}
