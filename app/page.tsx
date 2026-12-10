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

  return (
    <>
      <section className="hero">
        <h1>
          What did you <mark>agree to</mark>?
        </h1>
        <p>Paste a link to any terms or privacy policy. AI reads it, quotes it, and ranks it.</p>
        <form className="search" action={search}>
          <input name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Company name, or paste a link" aria-label="Search or paste a link" autoComplete="off" />
          <button>Check</button>
        </form>
        <div className="hint">Eight questions. Exact quotes. One score out of 100.</div>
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
          <span>{table.length} documents ranked</span>
        </h2>
        {rows.length === 0 ? (
          <p>{term ? "Nothing yet. Paste a link to read it." : "No readings yet. Paste a link to start."}</p>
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
          Higher is better for you. The tick marks the median. <Link href="/method">How we score</Link>
        </p>
      </section>
    </>
  );
}
