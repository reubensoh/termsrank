import { Fragment } from "react";
import { lastUpdated } from "@/lib/copy";
import type { Section } from "@/lib/legal";

export function LegalPage({ title, signed, sections }: { title: string; signed: string; sections: Section[] }) {
  return (
    <>
      <header className="doc-head">
        <h1>{title}</h1>
        <p className="dates">{lastUpdated(signed)}</p>
      </header>
      <div className="rows">
        {sections.map((s) => (
          <Fragment key={s.heading}>
            <h2>{s.heading}</h2>
            <div>
              {s.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          </Fragment>
        ))}
      </div>
    </>
  );
}
