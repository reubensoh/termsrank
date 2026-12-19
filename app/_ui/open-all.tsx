"use client";

import { useEffect, useState } from "react";
import { allOpenLabel } from "@/lib/copy";

const points = () => [...document.querySelectorAll<HTMLDetailsElement>(".points details")];

// Opens every point on the page, or closes them all once every one is open. The words follow the points, however
// they were opened.
export function OpenAll() {
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      const all = points();
      setAllOpen(all.length > 0 && all.every((d) => d.open));
    };
    check();
    // "toggle" does not bubble, so listen on the way down.
    document.addEventListener("toggle", check, true);
    return () => document.removeEventListener("toggle", check, true);
  }, []);
  return (
    <button
      className="link open-all"
      aria-expanded={allOpen}
      onClick={() => {
        const open = !allOpen;
        points().forEach((d) => (d.open = open));
        setAllOpen(open);
      }}
    >
      {allOpenLabel(allOpen)}
    </button>
  );
}
