import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { MAIN_SCORE, SHARE_HEADLINE, SITE } from "./copy";
import { CARD } from "./share";

// The picture a shared link shows. The site's own paper, ink and type.
const font = (family: string, weight: number) => readFile(join(process.cwd(), `node_modules/@fontsource/${family}/files/${family}-latin-${weight}-normal.woff`));
const INK = "#1d2738";
const INK_2 = "#3e4859";
const TRACK = "#e1ded5";

// Short, so a corrected score or a hidden document does not linger.
const CACHE = "public, max-age=0, s-maxage=600";

// The TermsRank mark: the pink square and its three bars.
const Mark = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 30 30">
    <rect width="30" height="30" rx="4.7" ry="4.7" fill="#efc6da" />
    <rect x="6.22" y="7.14" width="4.16" height="4.48" />
    <rect x="19.62" y="7.14" width="4.16" height="6.56" />
    <rect x="12.89" y="7.14" width="4.16" height="15.73" />
  </svg>
);

// "header" puts the small mark and name at the top, for a document's card. The site's own card carries them large.
// The footer line shows only when there is one: the voice sweep (signed 27 Dec 2026) dropped the AI line, and an
// unchecked card carries no check line.
async function render(body: ReactNode, footer: string | null, header = true) {
  const [serif, sans, bold] = await Promise.all([font("source-serif-4", 600), font("public-sans", 400), font("public-sans", 600)]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f7f6f2", color: INK, padding: "48px 72px 44px", fontFamily: "Sans" }}>
        {header && (
          <div style={{ display: "flex", alignItems: "center" }}>
            <Mark size={52} />
            <div style={{ marginLeft: 18, fontFamily: "Serif", fontSize: 40 }}>{SITE}</div>
          </div>
        )}
        {body}
        {footer && <div style={{ display: "flex", borderTop: `3px solid ${INK}`, paddingTop: 20, fontSize: 24, color: INK_2 }}>{footer}</div>}
      </div>
    ),
    {
      ...CARD,
      headers: { "cache-control": CACHE },
      fonts: [
        { name: "Serif", data: serif, weight: 600 },
        { name: "Sans", data: sans, weight: 400 },
        { name: "Sans", data: bold, weight: 600 },
      ],
    },
  );
}

// The site's own card (Grace, 21 Dec 2026): the mark and name, large, and one line under them that never wraps.
export const siteCard = () =>
  render(
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <Mark size={132} />
        <div style={{ marginLeft: 40, fontFamily: "Serif", fontSize: 128, lineHeight: 1, letterSpacing: -3 }}>{SITE}</div>
      </div>
      <div style={{ display: "flex", marginTop: 44, fontFamily: "Serif", fontSize: 64, lineHeight: 1.1, letterSpacing: -1, color: INK_2, whiteSpace: "nowrap" }}>{SHARE_HEADLINE}</div>
    </div>,
    null,
    false,
  );

// "check" says we checked this reading, as it stands when the card is made; null when it is unchecked.
// "place" is its place in its own table, as a signed-out visitor sees it; null when it has none (the PO, 28 Dec 2026).
type DocCard = { company: string; kind: string; value: string; readOn: string; from: string | null; check: string | null; place: string | null };
export const docCard = (d: DocCard) =>
  render(
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
      <div style={{ display: "block", fontFamily: "Serif", fontSize: d.company.length > 22 ? 60 : 78, lineHeight: 1.1, letterSpacing: -1.5, lineClamp: 1 }}>{d.company}</div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 12, fontSize: 32, color: INK_2 }}>
        {d.kind}
        {d.from && <div style={{ marginLeft: 24, padding: "4px 14px", border: `2px solid ${INK}`, fontSize: 24, fontWeight: 600, color: INK }}>{d.from}</div>}
      </div>
      <div style={{ display: "flex", marginTop: 22, fontSize: 26, color: INK_2 }}>{MAIN_SCORE}</div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 4 }}>
        <div style={{ display: "flex", alignItems: "flex-end" }}>
          <div style={{ fontFamily: "Serif", fontSize: 132, lineHeight: 1, letterSpacing: -4 }}>{d.value}</div>
          <div style={{ marginLeft: 14, marginBottom: 14, fontSize: 36, color: INK_2 }}>/ 100</div>
        </div>
        <div style={{ marginBottom: 18, fontSize: 26, color: INK_2 }}>{d.readOn}</div>
      </div>
      <div style={{ display: "flex", marginTop: 14, height: 16, background: TRACK }}>
        <div style={{ width: `${d.value}%`, height: 16, background: INK }} />
      </div>
    </div>,
    [d.place, d.check].filter(Boolean).join(" ") || null,
  );

// One point's card (the PO, 2 Jan 2027): the company, the question, our answer and the document's own words. No AI
// words on a card, as on the reading's card; the check line only when the reading is checked.
type PointCard = { company: string; kind: string; question: string; answer: string; quote: string; check: string | null };
export const pointCard = (d: PointCard) => {
  const words = d.quote.trim().split(/\s+/).length;
  return render(
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
      <div style={{ display: "flex", fontSize: 28, color: INK_2 }}>{`${d.company} · ${d.kind}`}</div>
      <div style={{ display: "flex", marginTop: 10, fontFamily: "Serif", fontSize: 50, lineHeight: 1.1, letterSpacing: -1 }}>{d.question}</div>
      <div style={{ display: "flex", marginTop: 14, fontSize: 32, fontWeight: 600 }}>{d.answer}</div>
      <div style={{ display: "block", marginTop: 20, paddingLeft: 22, borderLeft: `6px solid ${TRACK}`, fontFamily: "Serif", fontSize: words > 45 ? 24 : words > 25 ? 28 : 34, lineHeight: 1.3, color: INK_2 }}>
        {`“${d.quote.trim()}”`}
      </div>
    </div>,
    d.check,
  );
};
