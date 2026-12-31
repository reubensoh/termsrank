"use client";

import { Fragment, useState, type KeyboardEvent, type MouseEvent } from "react";
import Link from "next/link";
import { LineMark } from "./linemark";
import { RegionFlags } from "./region-flags";
import type { Flag } from "@/lib/region-address";
import { OPEN_ROW } from "@/lib/copy";
import { labelWords, POINTS, type Label } from "@/lib/questions";

// One row of a league table, worked out on the server: the client only opens and closes it.
export type BoardRow = {
  id: string;
  slug: string;
  company: string;
  line: string;
  rank: number;
  shared: boolean;
  joint: string; // "joint 2nd", for screen readers
  score: string;
  bar: string; // the bar's label
  width: number;
  median: number | null;
  clarity: string;
  scored: string; // "Scored on 5/8 points"
  region: string | null; // "For people in Singapore."
  flags: Flag[];
  points: { n: number; label: Label; muted: boolean }[];
};

// The five labels, most in your favour first. Each keeps its own words, as on the document page.
const KEY: Label[] = ["C", "CC", "N", "R", "X"];

// A click or tap anywhere on a row opens its eight points in place; so does its name, which is a button. One row is
// open at a time. Escape closes it and puts focus back on the name. The full reading is a link inside.
export function BoardRows({ rows }: { rows: BoardRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen((now) => (now === id ? null : id));
  const onRow = (e: MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest("a")) return;
    toggle(id);
  };
  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key !== "Escape") return;
    setOpen(null);
    document.getElementById(`rowb-${id}`)?.focus();
  };
  return (
    <tbody>
      {rows.map((d) => {
        const shown = open === d.id;
        return (
          <Fragment key={d.id}>
            <tr className={shown ? "open" : undefined} onClick={(e) => onRow(e, d.id)} onKeyDown={(e) => onKey(e, d.id)}>
              <td className="rank num">
                {d.shared ? (
                  <>
                    <span aria-hidden="true">
                      <span className="eq">=</span>
                      {d.rank}
                    </span>
                    <span className="sr">{d.joint}</span>
                  </>
                ) : (
                  d.rank
                )}
              </td>
              <td className="who">
                <button type="button" className="rowb" id={`rowb-${d.id}`} aria-expanded={shown} aria-controls={`det-${d.id}`}>
                  {d.company}
                </button>
                <RegionFlags flags={d.flags} spoken />
                <span>{d.line}</span>
              </td>
              <td className="sc">
                <div className="scorecell">
                  <b className="num">{d.score}</b>
                  <div className="bar" role="img" aria-label={d.bar}>
                    <i style={{ width: `${d.width}%` }} />
                    {d.median != null && <u style={{ left: `${d.median}%` }} />}
                  </div>
                </div>
              </td>
              <td className="cl num">{d.clarity}</td>
              <td className="chev" aria-hidden="true">
                <svg width="12" height="8" viewBox="0 0 12 8">
                  <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </td>
            </tr>
            <tr className="det" id={`det-${d.id}`} hidden={!shown} onKeyDown={(e) => onKey(e, d.id)}>
              <td colSpan={5}>
                <PointsDetail d={d} />
              </td>
            </tr>
          </Fragment>
        );
      })}
    </tbody>
  );
}

// The open row of one document: how many points it is scored on, any region, the link to the full reading, and its
// eight marks with the key. The company board opens each document to the same (the PO, 1 Jan 2027).
export function PointsDetail({ d }: { d: Pick<BoardRow, "scored" | "region" | "slug" | "points"> }) {
  return (
    <div className="det-in">
      <div className="det-meta">
        <p>
          <b>{d.scored}</b>
        </p>
        {d.region && <p>{d.region}</p>}
        <p>
          <Link href={`/d/${d.slug}`}>{OPEN_ROW.full}</Link>
        </p>
      </div>
      <div className="det-points">
        <div className="strip">
          {d.points.map((p) => (
            <div key={p.n}>
              <LineMark label={p.label} muted={p.muted} />
              {p.n} {POINTS[p.n - 1].short}
              {/* The mark is a picture, so a screen reader hears its words too. */}
              <span className="vh">: {labelWords(p.label, p.n)}</span>
            </div>
          ))}
        </div>
        <div className="key">
          {KEY.map((l) => (
            <span key={l}>
              <LineMark label={l} /> {labelWords(l, 0)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
