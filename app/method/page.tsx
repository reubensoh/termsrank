import { EXPECTED, labelWords, MIN_TO_RANK, POINTS, VALUE, type Label } from "@/lib/questions";
import { CLARITY_BANDS, ORIGIN_LINE } from "@/lib/copy";
import { MODEL, PROMPT_VERSION } from "@/lib/versions";

export const metadata = { title: "How we score" };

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
        <h2>Where the middle sits</h2>
        <div>
          <p>The middle is what the law already expects.</p>
          <p>For data, we looked at GDPR, PDPA and CCPA.</p>
          <p>Doing more for you scores higher. Reserving more scores lower.</p>
          <p>Running the service is not the same as profiling you.</p>
        </div>
        <h2>Fair by document type</h2>
        <div>
          <p>A privacy policy is marked on questions {EXPECTED.privacy.join(", ")}.</p>
          <p>Terms of service are marked on questions {EXPECTED.terms.join(", ")}.</p>
          <p>Extra answers count too. Silence elsewhere costs nothing.</p>
          <p>A document needs {MIN_TO_RANK} marked points to be ranked.</p>
        </div>
        <h2>The sum</h2>
        <div>
          <p>Score = marks earned ÷ points marked. Out of 100.</p>
          <p>All questions weigh the same. Equal scores share a place.</p>
        </div>
        <h2 id="clarity">Clarity</h2>
        <div>
          <p>Clarity marks how plainly a document is written.</p>
          <p>It looks at plain words, short sentences and clear headings.</p>
          <p>The AI gives one mark out of 100:</p>
          <ul>
            {CLARITY_BANDS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p>Clarity is shown beside the score. It never changes the rank.</p>
        </div>
        <h2>What a reading is</h2>
        <div>
          <p>Our readings are made with Anthropic&apos;s Claude.</p>
          <p>No person has checked these readings yet.</p>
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
