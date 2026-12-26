import { MISSION, SUPPORT } from "@/lib/mission";
import { MISSION_NAV } from "@/lib/copy";

export const metadata = { title: MISSION.title, alternates: { canonical: "/mission" } };

// The mission, as the PO settled it (25 Dec 2026), centred like the home page's opening (the PO, 26 Dec 2026): the
// title and its first line as the opening, then one centred reading column. Lines of the text itself head its parts,
// so the words and their order are exactly as signed.
const [opening, ...first] = MISSION.before.slice(0, 4);
const [built, ...second] = MISSION.before.slice(4);

export default function Page() {
  return (
    <>
      <section className="hero mission-hero">
        <div className="kicker">{MISSION_NAV}</div>
        <h1>{MISSION.title}</h1>
        <p className="lede">{opening}</p>
      </section>
      <article className="mission">
        {first.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <h2>{built}</h2>
        {second.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p>
          {MISSION.open.lead}
          <a href={`mailto:${SUPPORT}`}>{MISSION.open.link}</a>
          {MISSION.open.end}
        </p>
        <p className="aim">
          {MISSION.mission.lead}
          <strong>{MISSION.mission.bold}</strong>
        </p>
        <p className="close">{MISSION.close}</p>
      </article>
    </>
  );
}
