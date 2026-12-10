import Link from "next/link";
import { search } from "./actions";
import { kindWords, loadLeague } from "@/lib/league";

export const maxDuration = 300;

const PROBLEMS: Record<string, string> = {
  address: "We could not use that address. Paste a full https link.",
  limit: "You have used your three readings for today.",
  save: "We could not save that. Try again.",
};

export default async function Home({ searchParams }: PageProps<"/">) {
  const { q, problem } = await searchParams;
  const { docs, table, median } = await loadLeague();
  const term = typeof q === "string" ? q.toLowerCase() : "";
  const rows = term ? table.filter((d) => `${d.company} ${d.title} ${d.industry}`.toLowerCase().includes(term)) : table;

  // Mini leagues: top three per industry, biggest industries first.
  const groups = new Map<string, typeof table>();
  for (const d of table) {
    const key = (d.industry || "Other").trim();
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const minis = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  return (
    <>
      <section className="hero">
        <h1>
          What did you <mark>agree to</mark>?
        </h1>
        <p>Nobody reads the terms. Paste a link and our AI will.</p>
        <form className="search" action={search}>
          <input name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Company name, or paste a link" aria-label="Search or paste a link" autoComplete="off" />
          <button>Check</button>
        </form>
        <div className="hint">Eight questions, answered in the document&apos;s own words. Scored out of 100.</div>
        {typeof problem === "string" && PROBLEMS[problem] && <p className="problem">{PROBLEMS[problem]}</p>}
      </section>

      {!term && docs.length > 0 && (
        <section className="sec">
          <h2>Recently read</h2>
          <div className="recent">
            {docs.slice(0, 4).map((d) => (
              <Link key={d.id} href={`/d/${d.slug}`}>
                <b>{d.company}</b>
                <i>{kindWords(d.doc_type)}</i>
                <strong className="num">{d.score.ranked ? d.score.value.toFixed(1) : "n/a"}</strong>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="sec">
        <h2>
          {term ? `Results for “${q}”` : "The league table"}
          <span>
            {table.length} documents ranked · median {median.toFixed(1)}
          </span>
        </h2>
        {rows.length === 0 ? (
          <p>{term ? "Not on the table yet. Paste its link above." : "No readings yet. Paste a link to start."}</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>#</th>
                <th>Document</th>
                <th className="sc">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="rank num">{d.rank}</td>
                  <td className="who">
                    <Link href={`/d/${d.slug}`}>{d.company}</Link>
                    <span>
                      {kindWords(d.doc_type)} · {d.industry}
                    </span>
                  </td>
                  <td className="sc">
                    <div className="scorecell">
                      <b className="num">{d.score.value.toFixed(1)}</b>
                      <div className="bar">
                        <i style={{ width: `${d.score.value}%` }} />
                        <u style={{ left: `${median}%` }} title="Median" />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small">
          Higher is better for you. The tick marks the median, {median.toFixed(1)}. <Link href="/method">How we score</Link>
        </p>
      </section>

      {!term && minis.length > 0 && (
        <section className="sec">
          <h2>
            By industry
            <span>Top three in each</span>
          </h2>
          <div className="minis">
            {minis.map(([name, list]) => (
              <div className="mini" key={name}>
                <h3>
                  {name}
                  <span>{list.length} ranked</span>
                </h3>
                <ol>
                  {list.slice(0, 3).map((d, i) => (
                    <li key={d.id}>
                      <i className="num">{i + 1}</i>
                      <Link href={`/d/${d.slug}`}>
                        {d.company}
                        <small>{kindWords(d.doc_type)}</small>
                      </Link>
                      <b className="num">{d.score.value.toFixed(1)}</b>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
