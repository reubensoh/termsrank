import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { SITE, SITE_AI_LINE } from "./copy";
import { CARD } from "./share";

// The picture a shared link shows. The site's own paper, ink and type.
const font = (family: string, weight: number) => readFile(join(process.cwd(), `node_modules/@fontsource/${family}/files/${family}-latin-${weight}-normal.woff`));
const INK = "#1d2738";
const INK_2 = "#3e4859";
const TRACK = "#e1ded5";

// Short, so a corrected score or a hidden document does not linger.
const CACHE = "public, max-age=0, s-maxage=600";

async function render(body: ReactNode, footer: string) {
  const [serif, sans, bold] = await Promise.all([font("source-serif-4", 600), font("public-sans", 400), font("public-sans", 600)]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f7f6f2", color: INK, padding: "48px 72px 44px", fontFamily: "Sans" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <svg width="52" height="52" viewBox="0 0 30 30">
            <rect width="30" height="30" rx="4.7" ry="4.7" fill="#efc6da" />
            <rect x="6.22" y="7.14" width="4.16" height="4.48" />
            <rect x="19.62" y="7.14" width="4.16" height="6.56" />
            <rect x="12.89" y="7.14" width="4.16" height="15.73" />
          </svg>
          <div style={{ marginLeft: 18, fontFamily: "Serif", fontSize: 40 }}>{SITE}</div>
        </div>
        {body}
        <div style={{ display: "flex", borderTop: `3px solid ${INK}`, paddingTop: 20, fontSize: 24, color: INK_2 }}>{footer}</div>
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

export const siteCard = (headline: string, line: string) =>
  render(
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
      <div style={{ fontFamily: "Serif", fontSize: 96, lineHeight: 1.1, letterSpacing: -2 }}>{headline}</div>
      <div style={{ marginTop: 26, fontSize: 34, color: INK_2 }}>{line}</div>
    </div>,
    SITE_AI_LINE,
  );

// "check" is the line that says whether a person checked this reading, as it stands when the card is made.
type DocCard = { company: string; kind: string; value: string; readOn: string; from: string | null; check: string };
export const docCard = (d: DocCard) =>
  render(
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
      <div style={{ display: "block", fontFamily: "Serif", fontSize: d.company.length > 22 ? 60 : 78, lineHeight: 1.1, letterSpacing: -1.5, lineClamp: 1 }}>{d.company}</div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 12, fontSize: 32, color: INK_2 }}>
        {d.kind}
        {d.from && <div style={{ marginLeft: 24, padding: "4px 14px", border: `2px solid ${INK}`, fontSize: 24, fontWeight: 600, color: INK }}>{d.from}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 22 }}>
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
    d.check,
  );
