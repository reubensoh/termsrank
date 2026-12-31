"use client";

import { Fragment, useState, type KeyboardEvent, type MouseEvent } from "react";
import Link from "next/link";

// One company on the board, worked out on the server: the client only opens and closes it. Names and numbers only.
export type CompanyBoardRow = {
  id: string;
  company: string;
  brands: string; // "Facebook, Instagram, WhatsApp", or empty
  lines: string[]; // "Average of 3 sets, 20.7 to 48.1.", any regional versions, any not counted
  rank: number;
  shared: boolean;
  joint: string; // "joint 2nd", for screen readers
  score: string;
  bar: string;
  width: number;
  clarity: string;
  sets: {
    key: string;
    name: string; // the product, with its region when it has one
    only: string | null; // "Terms only", "Privacy policy only", or none
    docs: { id: string; slug: string; name: string; score: string; place: string | null }[];
  }[];
};

// A click or tap anywhere on a row opens the documents it averages, as the document board does. One row is open at a
// time. Escape closes it and puts focus back on the name. Each document is a link to its own page.
export function CompanyRows({ rows, heading }: { rows: CompanyBoardRow[]; heading: string }) {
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
                {d.brands && <span>{d.brands}</span>}
                {d.lines.map((l) => (
                  <span key={l} className="co-line">
                    {l}
                  </span>
                ))}
              </td>
              <td className="sc">
                <div className="scorecell">
                  <b className="num">{d.score}</b>
                  <div className="bar" role="img" aria-label={d.bar}>
                    <i style={{ width: `${d.width}%` }} />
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
                <div className="co-sets">
                  <p className="co-head">
                    <b>{heading}</b>
                  </p>
                  {d.sets.map((s) => (
                    <div key={s.key} className="co-set">
                      <p className="co-name">
                        {s.name}
                        {s.only && <small>{s.only}</small>}
                      </p>
                      <ul>
                        {s.docs.map((doc) => (
                          <li key={doc.id}>
                            <Link href={`/d/${doc.slug}`}>{doc.name}</Link>
                            {doc.place && <small>{doc.place}</small>}
                            <b className="num">{doc.score}</b>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </td>
            </tr>
          </Fragment>
        );
      })}
    </tbody>
  );
}
