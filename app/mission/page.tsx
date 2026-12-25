import { MISSION, SUPPORT } from "@/lib/mission";
import { MISSION_NAV } from "@/lib/copy";

export const metadata = { title: MISSION.title };

// The mission, as the PO settled it (25 Dec 2026), laid out like the method page (26 Dec 2026): the margin and reading
// columns, a heavy rule to open, a hairline between rows. Each row is headed by a line of the text itself, so the
// words and their order are exactly as signed. The last row has no heading: the mission sentence closes the page.
const [opening, ...first] = MISSION.before.slice(0, 4);
const [built, ...second] = MISSION.before.slice(4);

export default function Page() {
  return (
    <>
      <header className="doc-head">
        <div className="co">{MISSION_NAV}</div>
        <h1>{MISSION.title}</h1>
      </header>
      <div className="rows mission">
        <h2>{opening}</h2>
        <div>
          {first.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>

        <h2>{built}</h2>
        <div>
          {second.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>
            {MISSION.open.lead}
            <a href={`mailto:${SUPPORT}`}>{MISSION.open.link}</a>
            {MISSION.open.end}
          </p>
        </div>

        <div className="gap" aria-hidden="true" />
        <div>
          <p className="aim">
            {MISSION.mission.lead}
            <strong>{MISSION.mission.bold}</strong>
          </p>
          <p>{MISSION.close}</p>
        </div>
      </div>
    </>
  );
}
