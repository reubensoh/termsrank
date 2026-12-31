import { EXPECTED, labelWords, MIN_TO_RANK, POINTS, VALUE, type Label } from "@/lib/questions";
import { CLARITY_CURVES, CLARITY_WEIGHTS, WORDS_PER_MINUTE } from "@/lib/clarity";
import { kindWords } from "@/lib/league";
import { ARCHIVE_ON } from "@/lib/archive-copy";
import {
  CLARITY_METHOD_AVERAGE,
  CLARITY_METHOD_CURVE,
  CLARITY_METHOD_INTRO,
  CLARITY_NOT_RANKED,
  CLARITY_TABLE,
  clarityRows,
  EQUAL_SCORES,
  HEADINGS_FOUND,
  METHOD_AI,
  METHOD_KEEP,
  METHOD_BUSINESS,
  METHOD_COMPANIES,
  METHOD_CHECK,
  METHOD_ENDS,
  METHOD_PAGE,
  METHOD_SCOPE,
  METHOD_STANDARD,
  METHOD_STANDARD_HEADING,
  METHOD_STRICT,
  METHOD_TWICE,
} from "@/lib/copy";

export const metadata = { title: "How we score", alternates: { canonical: "/method" } };

// The values that score 100 and 0, from the formula itself, so the page never drifts from the code.
const CUTOFFS = {
  gradeFull: CLARITY_CURVES.grade.best,
  gradeZero: CLARITY_CURVES.grade.worst,
  sentFull: CLARITY_CURVES.meanSentenceWords.best,
  sentZero: CLARITY_CURVES.meanSentenceWords.worst,
  minFull: CLARITY_CURVES.minutesToRead.best,
  minZero: CLARITY_CURVES.minutesToRead.worst,
  headFull: CLARITY_CURVES.headingsPer1000.best,
  wpm: WORDS_PER_MINUTE,
};

const LABELS: Label[] = ["C", "CC", "N", "X", "R"];

// Five blocks, after an outside review (the PO, 23 Dec 2026): the score in short, the questions and answers, the
// standard, clarity, and how a reading is made. The model and prompt of each reading are on its own page, under About
// this reading.
export default function Page() {
  return (
    <>
      <header className="doc-head">
        <div className="co">Method</div>
        <h1>How we score</h1>
      </header>
      <div className="rows">
        <h2>{METHOD_PAGE.short}</h2>
        <div>
          <p>Every document gets the same eight questions.</p>
          <p>Score = marks earned ÷ points marked. Out of 100.</p>
          <p>{METHOD_ENDS.join(" ")}</p>
          <p>All questions weigh the same. {EQUAL_SCORES}</p>
          {/* "main": signed by the PO, 28 Dec 2026. Other documents rank on the points they answer themselves. */}
          <p>A main document needs {MIN_TO_RANK} marked points to be ranked.</p>
        </div>

        <h2>{METHOD_PAGE.questions}</h2>
        <div>
          <table className="mtable">
            <thead>
              <tr>
                <th className="n">{METHOD_PAGE.cols.n}</th>
                <th>{METHOD_PAGE.cols.question}</th>
                <th className="mk">{kindWords("terms")}</th>
                <th className="mk">{kindWords("privacy")}</th>
              </tr>
            </thead>
            <tbody>
              {POINTS.map((p) => (
                <tr key={p.n}>
                  <td className="n">{p.n}</td>
                  <td>{p.q}</td>
                  <td className="mk">{EXPECTED.terms.includes(p.n) ? METHOD_PAGE.cols.marked : ""}</td>
                  <td className="mk">{EXPECTED.privacy.includes(p.n) ? METHOD_PAGE.cols.marked : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Extra answers count too. Silence elsewhere costs nothing.</p>
          {METHOD_SCOPE.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>{METHOD_BUSINESS.join(" ")}</p>
          <table className="mtable">
            <thead>
              <tr>
                <th>{METHOD_PAGE.cols.answer}</th>
                <th className="num">{METHOD_PAGE.cols.marks}</th>
              </tr>
            </thead>
            <tbody>
              {LABELS.map((l) => (
                <tr key={l}>
                  <td>{labelWords(l, 0)}</td>
                  <td className="num">{VALUE[l] * 100}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>An answer needs an exact quote from the document.</p>
          <p>Quotes we cannot find in the text are dropped.</p>
          <h3>Opt-outs and licences</h3>
          {METHOD_STRICT.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <h2>{METHOD_STANDARD_HEADING}</h2>
        <div>
          {METHOD_STANDARD.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <h2 id="companies">{METHOD_COMPANIES.heading}</h2>
        <div>
          {METHOD_COMPANIES.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        <h2 id="clarity">Clarity</h2>
        <div>
          <p>{CLARITY_METHOD_INTRO.join(" ")}</p>
          <table className="mtable">
            <thead>
              <tr>
                <th>{CLARITY_TABLE.measure}</th>
                <th className="what">{METHOD_PAGE.cols.what}</th>
                <th>{METHOD_PAGE.cols.full}</th>
                <th>{METHOD_PAGE.cols.zero}</th>
                <th>{METHOD_PAGE.cols.counts}</th>
              </tr>
            </thead>
            <tbody>
              {clarityRows(CUTOFFS).map((r) => (
                <tr key={r.key}>
                  <td>
                    <b>{r.name}</b>
                  </td>
                  <td className="what">{r.what}</td>
                  <td>{r.full}</td>
                  <td>{r.zero}</td>
                  <td>{METHOD_PAGE.weight(CLARITY_WEIGHTS[r.key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {CLARITY_METHOD_CURVE} {CLARITY_METHOD_AVERAGE} {CLARITY_NOT_RANKED}
          </p>
          <p>{HEADINGS_FOUND.join(" ")}</p>
        </div>

        <h2>{METHOD_PAGE.making}</h2>
        <div>
          <p>{METHOD_AI}</p>
          {METHOD_TWICE.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {METHOD_CHECK.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>{METHOD_KEEP[0]}</p>
          {ARCHIVE_ON && <p>{METHOD_KEEP[1]}</p>}
          <p>We obey robots.txt.</p>
          <p>A reading is not legal advice.</p>
          <p>
            Think we got one wrong? Write to <a href="mailto:support@termsrank.com">support@termsrank.com</a>.
          </p>
        </div>
      </div>
    </>
  );
}
