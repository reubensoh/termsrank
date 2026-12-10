"use client";

// Opens or closes every point on the page.
export function OpenAll() {
  return (
    <button
      className="link open-all"
      onClick={() => {
        const all = [...document.querySelectorAll<HTMLDetailsElement>(".points details")];
        const open = all.some((d) => !d.open);
        all.forEach((d) => (d.open = open));
      }}
    >
      Open all
    </button>
  );
}
