import type { Label } from "@/lib/questions";

const X: Record<Label, number> = { C: 5, CC: 15, N: 25, R: 45, X: 25, U: 25 };

// A dot on a line. Left is you, right is the company. Dashed means not found. Unsteady has no dot: no answer held.
export function LineMark({ label, muted }: { label: Label; muted?: boolean }) {
  return (
    <svg width="50" height="12" viewBox="0 0 50 12" aria-hidden="true">
      <line x1="1" y1="6" x2="49" y2="6" stroke="currentColor" strokeWidth="1" strokeDasharray={label === "X" ? "2 3" : undefined} opacity={muted ? 0.35 : 1} />
      {label !== "X" && label !== "U" && <circle cx={X[label]} cy="6" r="4" fill="currentColor" />}
    </svg>
  );
}
