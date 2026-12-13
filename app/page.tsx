import type { CSSProperties } from "react";
import Link from "next/link";
import { search } from "./actions";
import { CheckButton } from "./_ui/check-button";
import { kindWords, loadLeague, medianOf } from "@/lib/league";
import { READINGS_OFF } from "@/lib/readings-switch";
import { barLabel, HOME_HEADLINE, TABLE_CAPTION } from "@/lib/copy";

export const maxDuration = 300;

const PROBLEMS: Record<string, string> = {
  address: "We could not use that address. Paste a full https link.",
  limit: "You have used your three readings for today.",
  save: "We could not save that. Try again.",
  off: READINGS_OFF,
};

export default async function Home({ searchParams }: PageProps<"/">) {
  const { q, problem, i } = await searchParams;
  const { docs, table, median: allMedian } = await loadLeague();
  const industry = typeof i === "string" ? i : "";
  const term = typeof q === "string" ? q.toLowerCase() : "";
  const inIndustry = industry ? table.filter((d) => d.industry === industry) : table;
  const rows = term ? table.filter((d) => `${d.company} ${d.title} ${d.industry}`.toLowerCase().includes(term)) : inIndustry;
  // An industry table carries its own median and its own places.
  const median = industry ? medianOf(rows.map((d) => d.score.value)) : allMedian;
  const place = (d: (typeof table)[number]) => (industry ? 1 + rows.filter((o) => o.score.value > d.score.value).length : d.rank);

  // Mini leagues: top three per industry, biggest industries first.
  const groups = new Map<string, typeof table>();
  for (const d of table) {
    const key = (d.industry || "Other").trim();
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const minis = [...groups.entries()].filter(([, list]) => list.length >= 3).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  return (
    <>
      <section className="hero">
        <h1>{HOME_HEADLINE}</h1>
        <p>Nobody reads the terms. Paste a link and our AI will.</p>
        <form className="search" action={search}>
          <input name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Company name, or paste a link" aria-label="Search or paste a link" autoComplete="off" />
          <CheckButton />
        </form>
        <div className="hint">Eight questions, answered in the document&apos;s own words. Scored out of 100.</div>
        {typeof problem === "string" && PROBLEMS[problem] && <p className="problem">{PROBLEMS[problem]}</p>}
      </section>

      {!term && !industry && docs.length > 0 && (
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
          {term ? `Results for “${q}”` : industry ? `${industry} league` : "The league table"}
          <span>
            {industry && <Link href="/">All industries</Link>}
            {industry && " · "}
            {term ? rows.length : inIndustry.length} documents ranked · median {median.toFixed(1)}
          </span>
        </h2>
        {rows.length === 0 ? (
          <p>{term ? "Not read yet. Paste the link to its terms page." : "No readings yet. Paste a link to start."}</p>
        ) : (
          <table className="board" style={{ "--med": median / 100 } as CSSProperties}>
            <caption className="sr">{TABLE_CAPTION}</caption>
            <thead>
              <tr>
                <th className="rank" scope="col">#</th>
                <th className="who" scope="col">Document</th>
                <th className="sc" scope="col" aria-sort="descending">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="rank num">{place(d)}</td>
                  <td className="who">
                    <Link href={`/d/${d.slug}`}>{d.company}</Link>
                    <span>
                      {kindWords(d.doc_type)} · {d.industry}
                    </span>
                  </td>
                  <td className="sc">
                    <div className="scorecell">
                      <b className="num">{d.score.value.toFixed(1)}</b>
                      <div className="bar" role="img" aria-label={barLabel(d.score.value)}>
                        <i style={{ width: `${d.score.value}%` }} />
                        <u style={{ left: `${median}%` }} />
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

      {!term && !industry && minis.length > 0 && (
        <section className="sec">
          <h2>
            By industry
            <span>Top three in each</span>
          </h2>
          <div className="minis">
            {minis.map(([name, list]) => (
              <div className="mini" key={name}>
                <h3>
                  <Link href={`/?i=${encodeURIComponent(name)}`}>{name}</Link>
                  <span>
                    {list.length} ranked · median {medianOf(list.map((d) => d.score.value)).toFixed(1)}
                  </span>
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
