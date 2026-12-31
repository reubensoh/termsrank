"use client";

import { Fragment, useState, type KeyboardEvent, type MouseEvent } from "react";
import { PointsDetail, type BoardRow } from "./board-rows";
import { RegionFlags } from "./region-flags";
import type { Flag } from "@/lib/region-address";

// One document under a company: the same columns as the company, and it opens to its eight points. No bar and no
// median line: the board's median is of companies' averages, a different measure from one document's score.
export type CompanyDocRow = Pick<BoardRow, "id" | "slug" | "score" | "bar" | "width" | "clarity" | "scored" | "region" | "flags" | "points"> & {
  name: string; // the product, or the document's own name when the product is the company itself
  line: string; // the document's name, and its region, under a product's name; empty otherwise
};

// One company on the board, worked out on the server: the client only opens and closes it. Names and numbers only.
export type CompanyBoardRow = {
  id: string;
  company: string;
  brands: string; // "Facebook, Instagram, WhatsApp", or empty
  flags: Flag[]; // its places, only when every document it has applies to a place (the PO, 1 Jan 2027)
  rank: number;
  shared: boolean;
  joint: string; // "joint 2nd", for screen readers
  score: string;
  bar: string;
  width: number;
  median: number | null;
  clarity: string;
  docs: CompanyDocRow[];
};

const Chev = () => (
  <svg width="12" height="8" viewBox="0 0 12 8">
    <path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

// A company's score with its bar. A document's score under it is the number alone, in the same place (the PO, 1 Jan
// 2027: the bars on every document were too busy), read out as the bar's words would be.
const ScoreCell = ({ score, bar, width, median }: { score: string; bar: string; width: number; median: number | null }) => (
  <td className="sc">
    <div className="scorecell">
      {/* The score is read once, from hidden words, as on a document row: the bar is hidden on a phone. */}
      <b className="num" aria-hidden="true">{score}</b>
      <span className="vh">{bar}</span>
      <div className="bar" aria-hidden="true">
        <i style={{ width: `${width}%` }} />
        {median != null && <u style={{ left: `${median}%` }} />}
      </div>
    </div>
  </td>
);
const DocScore = ({ score, bar }: { score: string; bar: string }) => (
  <td className="sc">
    <div className="scorecell">
      <b className="num" aria-hidden="true">{score}</b>
      <span className="vh">{bar}</span>
    </div>
  </td>
);

// A click or tap on a company opens its documents, each a row in the same columns (the PO, 1 Jan 2027). A click on a
// document opens its eight points, as on the documents board. One company and one document are open at a time.
// Escape closes the innermost open row and puts focus back on its name.
export function CompanyRows({ rows }: { rows: CompanyBoardRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [doc, setDoc] = useState<string | null>(null);
  const onCompany = (e: MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest("a")) return;
    setOpen((now) => (now === id ? null : id));
    setDoc(null);
  };
  const onDoc = (e: MouseEvent, id: string) => {
    if ((e.target as HTMLElement).closest("a")) return;
    setDoc((now) => (now === id ? null : id));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (doc) {
      document.getElementById(`rowb-${doc}`)?.focus();
      setDoc(null);
    } else if (open) {
      document.getElementById(`rowb-${open}`)?.focus();
      setOpen(null);
    }
  };
  return (
    <tbody onKeyDown={onKey}>
      {rows.map((c) => {
        const shown = open === c.id;
        return (
          <Fragment key={c.id}>
            <tr className={shown ? "open" : undefined} onClick={(e) => onCompany(e, c.id)}>
              <td className="rank num">
                {c.shared ? (
                  <>
                    <span aria-hidden="true">
                      <span className="eq">=</span>
                      {c.rank}
                    </span>
                    <span className="sr">{c.joint}</span>
                  </>
                ) : (
                  c.rank
                )}
              </td>
              <td className="who">
                <button type="button" className="rowb" id={`rowb-${c.id}`} aria-expanded={shown} aria-controls={c.docs.map((d) => `doc-${d.id}`).join(" ")}>
                  {c.company}
                </button>
                <RegionFlags flags={c.flags} spoken />
                {c.brands && <span>{c.brands}</span>}
              </td>
              <ScoreCell score={c.score} bar={c.bar} width={c.width} median={c.median} />
              <td className="cl num">{c.clarity}</td>
              <td className="chev" aria-hidden="true">
                <Chev />
              </td>
            </tr>
            {c.docs.map((d) => {
              const docShown = shown && doc === d.id;
              return (
                <Fragment key={d.id}>
                  <tr className={`co-doc${docShown ? " open" : ""}`} id={`doc-${d.id}`} hidden={!shown} onClick={(e) => onDoc(e, d.id)}>
                    <td className="rank" />
                    <td className="who">
                      <button type="button" className="rowb" id={`rowb-${d.id}`} aria-expanded={docShown} aria-controls={`det-${d.id}`}>
                        {d.name}
                      </button>
                      <RegionFlags flags={d.flags} spoken />
                      {d.line && <span>{d.line}</span>}
                    </td>
                    <DocScore score={d.score} bar={d.bar} />
                    <td className="cl num">{d.clarity}</td>
                    <td className="chev" aria-hidden="true">
                      <Chev />
                    </td>
                  </tr>
                  <tr className="det" id={`det-${d.id}`} hidden={!docShown}>
                    <td colSpan={5}>
                      <PointsDetail d={d} />
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </Fragment>
        );
      })}
    </tbody>
  );
}
