import { describe, expect, it } from "vitest";
import { makeDrag, type Row } from "@/lib/drag";

const setup = () => {
  const row: Row & { captured: number } = { scrollLeft: 100, dataset: {}, captured: 0, setPointerCapture() { this.captured++; } };
  return { row, drag: makeDrag() };
};
const press = (clientX: number, pointerType = "mouse", button = 0) => ({ clientX, pointerType, button });
const move = (clientX: number, buttons = 1) => ({ clientX, buttons, pointerId: 1 });

describe("dragging a row of cards", () => {
  it("scrolls the row, and its closing click opens nothing", () => {
    const { row, drag } = setup();
    drag.down(press(300), row);
    drag.move(move(200), row);
    expect(row.scrollLeft).toBe(200);
    expect(row.dataset.dragging).toBe("true");
    drag.up(row);
    expect(row.dataset.dragging).toBeUndefined();
    expect(drag.swallows({ detail: 1 })).toBe(true);
    expect(drag.swallows({ detail: 1 })).toBe(false);
  });

  it("leaves a plain click alone, even with a small shake", () => {
    const { row, drag } = setup();
    drag.down(press(300), row);
    drag.move(move(297), row);
    drag.up(row);
    expect(row.scrollLeft).toBe(100);
    expect(row.captured).toBe(0);
    expect(drag.swallows({ detail: 1 })).toBe(false);
  });

  it("stops when the button was let go outside the row", () => {
    const { row, drag } = setup();
    drag.down(press(300), row);
    drag.move(move(100, 0), row);
    drag.move(move(50, 1), row);
    expect(row.scrollLeft).toBe(100);
    expect(drag.swallows({ detail: 1 })).toBe(false);
  });

  it("never blocks the keyboard, or the next tap after a drag that was cut short", () => {
    const { row, drag } = setup();
    drag.down(press(300), row);
    drag.move(move(200), row);
    drag.up(row);
    expect(drag.swallows({ detail: 0 })).toBe(false);
    drag.down(press(300), row);
    drag.move(move(200), row);
    drag.up(row);
    drag.down(press(50, "touch"), row);
    expect(drag.swallows({ detail: 1 })).toBe(false);
  });

  it("leaves touch and the right button to the browser", () => {
    for (const p of [press(300, "touch"), press(300, "mouse", 2)]) {
      const { row, drag } = setup();
      drag.down(p, row);
      drag.move(move(100), row);
      expect(row.scrollLeft).toBe(100);
    }
  });
});
