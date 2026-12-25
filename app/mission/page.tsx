import { MISSION, SUPPORT } from "@/lib/mission";

export const metadata = { title: MISSION.title };

// The mission, as the PO settled it (25 Dec 2026). One reading column, as a letter.
export default function Page() {
  return (
    <>
      <header className="doc-head">
        <h1>{MISSION.title}</h1>
      </header>
      <article className="mission">
        {MISSION.before.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p>
          {MISSION.open.lead}
          <a href={`mailto:${SUPPORT}`}>{MISSION.open.link}</a>
          {MISSION.open.end}
        </p>
        <p>
          {MISSION.mission.lead}
          <strong>{MISSION.mission.bold}</strong>
        </p>
        <p>{MISSION.close}</p>
      </article>
    </>
  );
}
