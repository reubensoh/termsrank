import { EXPECTED, labelWords, MIN_TO_RANK, POINTS, VALUE, type Label } from "@/lib/questions";
import { Fragment } from "react";
import { CLARITY_CURVES, CLARITY_WEIGHTS, WORDS_PER_MINUTE } from "@/lib/clarity";
import { METHOD_CHECK, METHOD_SCOPE, METHOD_STRICT, METHOD_STANDARD, METHOD_STANDARD_HEADING, METHOD_BUSINESS, METHOD_ENDS, EQUAL_SCORES, HEADINGS_FOUND, CLARITY_METHOD_AVERAGE, CLARITY_METHOD_CURVE, CLARITY_METHOD_INTRO, CLARITY_NOT_RANKED, clarityMeasureLines, clarityWeightsLine, ORIGIN_LINE } from "@/lib/copy";
import { MODEL, PROMPT_VERSION } from "@/lib/versions";

export const metadata = { title: "How we score" };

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

export default function Page() {
  return (
    <>
      <header className="doc-head">
        <div className="co">Method</div>
        <h1>How we score</h1>
      </header>
      <div className="rows">
        <h2>Eight questions</h2>
        <div>
          <p>Every document gets the same eight questions.</p>
          <ol>
            {POINTS.map((p) => (
              <li key={p.n}>{p.q}</li>
            ))}
          </ol>
        </div>
        <h2>Five answers</h2>
        <div>
          <ul>
            {LABELS.map((l) => (
              <li key={l}>
                {labelWords(l, 0)}: {VALUE[l] * 100} marks
              </li>
            ))}
          </ul>
          <p>An answer needs an exact quote from the document.</p>
          <p>Quotes we cannot find in the text are dropped.</p>
        </div>
        <h2>{METHOD_STANDARD_HEADING}</h2>
        <div>
          {METHOD_STANDARD.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <h2>Opt-outs and licences</h2>
        <div>
          {METHOD_STRICT.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <h2>Fair by document type</h2>
        <div>
          {METHOD_SCOPE.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>A privacy policy is marked on questions {EXPECTED.privacy.join(", ")}.</p>
          <p>Terms of service are marked on questions {EXPECTED.terms.join(", ")}.</p>
          <p>Extra answers count too. Silence elsewhere costs nothing.</p>
          <p>A document needs {MIN_TO_RANK} marked points to be ranked.</p>
          <p>{METHOD_BUSINESS.join(" ")}</p>
        </div>
        <h2>The sum</h2>
        <div>
          <p>Score = marks earned ÷ points marked. Out of 100.</p>
          <p>All questions weigh the same. {EQUAL_SCORES}</p>
          <p>{METHOD_ENDS.join(" ")}</p>
        </div>
        <h2 id="clarity">Clarity</h2>
        <div>
          <p>{CLARITY_METHOD_INTRO.join(" ")}</p>
          <dl className="facts">
            {clarityMeasureLines(CUTOFFS).map(([name, line]) => (
              <Fragment key={name}>
                <dt>{name}</dt>
                <dd>{line}</dd>
              </Fragment>
            ))}
          </dl>
          <p>
            {HEADINGS_FOUND.join(" ")} {CLARITY_METHOD_CURVE} {clarityWeightsLine(CLARITY_WEIGHTS.grade, CLARITY_WEIGHTS.definedTerms)} {CLARITY_METHOD_AVERAGE} {CLARITY_NOT_RANKED}
          </p>
        </div>
        <h2>What a reading is</h2>
        <div>
          <p>Our readings are made with Anthropic&apos;s Claude.</p>
          {METHOD_CHECK.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>A reading is not legal advice.</p>
          <p>{ORIGIN_LINE}</p>
          <p>
            Think we got one wrong? Write to <a href="mailto:support@termsrank.com">support@termsrank.com</a>.
          </p>
          <p className="small">
            Model {MODEL}. Prompt {PROMPT_VERSION}. We obey robots.txt.
          </p>
        </div>
      </div>
    </>
  );
}
