---
name: termsrank-design
description: The TermsRank site look: palette tokens, type scale, spacing, table and page components, voice rules. Use for any TermsRank page.
---

# Read this first: how this skill fits this build

This skill describes the look the PO prefers: TermsRank's earlier site. The build in this repo is being moved to it.
**For the look** (palette, type, spacing, rule weights, components and the "Never use" list), this skill is the
target. **For words,** `lib/copy.ts` always wins: this skill holds no copy, and any words in its examples are history.

What differs in this build:

- **Light mode only.** The PO's rule. The dark values below are kept for reference only; do not build dark mode.
- **No team and tester frames.** Section 6 describes the earlier site. Everyone here sees the same pages.
- **The labels** are in `lib/questions.ts` (`labelWords`): "In your favour", "In your favour, with exceptions",
  "No promise either way", "The company keeps the right" (point 7 reads "You give up a right"), "We didn't find it".
- **The marks are a place on a line,** not the five squares in section 5 (`app/_ui/linemark.tsx`). Left is you,
  right is the company; not found is the line dashed, with no dot. The "Mark rules" still hold: nothing judges, no
  cross, no colour.
- **The score's name.** The earlier site called it "User Protection". This build doesn't use that name yet; the
  page words in `lib/copy.ts` and the pages decide.
- **The logo** is Grace's (11 Dec 2026). A flat pink rounded square (`#EFC6DA`) holds three black bars, with
  "TermsRank" beside it in Source Serif 700 (`app/_ui/logo-mark.tsx`, `app/icon.svg`, `app/apple-icon.jpg`). It
  replaces the highlighted wordmark. The mark's pink is the brand colour, not the highlighter: the highlighter still
  means only the exact quoted words. Never redraw or recolour the mark.
- **The banner** is `BANNER` and the footer is `MADE_BY`, both in `lib/copy.ts`.
- **`reference.html`** is the first concept. Its companies are fictional samples, with invented quotes and scores.
  Use it for the look, never for words, data or method.


# TermsRank design system: Highlighter on Ledger

Off white paper, one slate ink, hairline and heavy rules instead of boxes, and one pink highlighter
mark on the exact quoted words a label rests on. Authority comes from restraint, density and
visible sourcing, not from branding.

**The full example is `reference.html` in this folder.** It is one self-contained static page
with fictional sample data and these routes: `#leaderboard`,
`#doc/{key}` (try `#doc/sampledrive-terms`, `#doc/sampledevices-media`), `#doc/{key}/{point}` and `#method`.
Add `?frame=tester` to see the neutral tester frame. Copy markup, CSS and behaviour from it; do
not reinvent a component this file already describes. Its scores, quotes and dates are invented,
and its scoring arithmetic is placeholder only: take the method from the product, not from it.

## 1. Voice rules

- **Every word a page shows comes from `lib/copy.ts`.** A line marked "Signed by the PO" is used word for word. A
  new line is a placeholder until the PO signs it. This skill holds no copy.
- British spelling. At most 10 words a sentence. No dashes. Short, plain sentences.
- A finding says what the document says, never what the company does, with no adjective about the company.
- No overall or combined score. Equal scores share a place and are listed by name.
- Never: worst, bad, dangerous, red flag, avoid, unsafe, safe, trust, badge, seal, certified, approved, verified, meets
  the standard. Never invite a company to display its score.
- Every page carries the banner (`BANNER`) first and the footer (`MADE_BY`) last.

### Mark rules (these still hold)

- Marks never judge: no cross, strike, slash, red or warning glyph on any point. The words beside a mark carry the
  meaning.
- "Not found" is neutral, never a fail mark.
- Marks stay in the slate ink. No colour ever signals fail or danger.
- The X glyph is used for nothing at all, anywhere (no close buttons drawn as X either).

## 2. Palette tokens

One ink, one paper, one pink. Define them on `:root`. This build is light mode only: the Dark column is reference
only. `body` always gets `background: var(--paper)`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#F7F6F2` | `#12161D` | Page ground |
| `--paper-2` | `#EDEBE4` | `#1B2029` | Test banner, hover row, open row, flash on jump |
| `--ink` | `#1D2738` | `#E6E9EF` | Text, marks, bars, links, heavy rules, focus ring |
| `--ink-2` | `#3E4859` | `#BCC3CF` | Secondary text, captions, quiet marks in the open row |
| `--ink-3` | `#5E6778` | `#939CAD` | Quietest text: unranked figures, placeholders, quote mark |
| `--rule` | `#D8D4CA` | `#2C3341` | Row hairlines, panel dividers |
| `--track` | `#E1DED5` | `#272E3B` | Empty part of a score bar |
| `--hl` | `rgba(242,104,178,.36)` | `rgba(242,104,178,.42)` | The highlighter, and nothing else |
| `--edge` | `#D3CFC4` | `#05070A` | Flat offset shadow of the point preview only |

Set `color-scheme: light` / `dark` with each set.

**The pink highlighter has exactly one meaning: the exact words a label rests on.** It sits on
those words inside every quote and nowhere else: not on the wordmark, links, numbers, buttons,
headings, hover states or decoration. It is drawn static (never animated in) as a `<mark>`:
background-image of `--hl`, 80% of the line height at 62% down, slightly irregular radius
`.3em .12em .34em .16em`, `box-decoration-break: clone`. Copy the `mark{}` rule from the reference.
Ink keeps 9.8:1 (light) and 7.2:1 (dark) on the highlight.

## 3. Type

Google Fonts, one link:
`https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400&display=swap`

- **Public Sans** for reading, labels, data and controls. Every number gets
  `font-variant-numeric: tabular-nums lining-nums`.
- **Source Serif 4** for headings, quotes and the display figures (table rank, table Protection
  score, document page scores and rank). Figures are tabular and lining here too.

| Role | Face, weight, size (desktop / tablet / phone) |
|---|---|
| Document page title | Serif 600, 58 / 50 / 38, line 1.03, tracking -0.024em |
| Leaderboard h1 | Serif 600, 46 / 38 / 31, line 1.06 |
| Protection figure, document page | Serif 600, 88 / 74 / 64, line .84; "out of 100" beside it at 16 |
| Rank figure, document page | Serif 600, 46 / 46 / 38 ("5th", "of 6 ranked" at 16) |
| Protection figure, table | Serif 600, 38 / 32 / 30 |
| Rank numeral, table | Serif 600, 34 / 30 / 25; tie "=" at .6em, regular, `--ink-2` |
| Quote | Serif 400: xl 34, lg 27, md 21, sm 17 (phone 25, 22, 19) |
| Section head (`.sech h2`) | Serif 600, 30 (26 phone) |
| Group head on document page | Serif 600, 22; the not found group in Public Sans 500, 18 |
| Divider title in table | Serif 600, 21 (19 phone) |
| Body, lede | Public Sans 400, 17 / 18, line 1.5 |
| Row document name | Public Sans, company 650, title 400, 18.5 (15.5 phone) |
| "What it says" text | 16.5; the "What it says" head 14, 600, `--ink-2` |
| Captions, meta, dateline | 14 to 15.5, `--ink-2` |
| Smallest | 13 (column heads 14, strip labels and median label 13). Never below 12.5 |

## 4. Spacing and grid

- Page: `.wrap` max 1296px, side gutter 32px (16px at 640 and below). No horizontal page scroll
  at any width down to 320px.
- The one layout device: margin and reading columns, `grid-template-columns: 340px 1fr`, gap 56
  (280px / 40 at 1099; single column at 820). Section heads, findings, the method page and the
  "Lines that moved a score" list all use it.
- Breakpoints: 1099, 1040 (index drops short names), 900 (open row stacks), 820, 640 (phone
  table), 380, 340.
- Vertical rhythm (desktop): banner 7 top and bottom; site header 60 high; leaderboard mast 40
  top; tools row 28 / 20; table head 58; ranked row 78, unranked row 62; open row bottom 26;
  group divider 34 top; document header 26 / 30; points block 56 top; finding 30 / 34; section
  72 top; footer 88 above.
- **Three rule weights, each with one job.** 2px `--ink` opens a page section or the table (under
  the column heads, top of the score band, under `.sech`, top of the footer). 1px `--ink` opens a
  group (table dividers, document page label groups). 1px `--rule` separates rows. Nothing else
  draws a line.

## 5. Components

The components below are the first concept. Before copying one, check the live component in `app/_ui`.
Any words inside them are history: take words from `lib/copy.ts`.

### Test banner
`.banner`: `--paper-2` strip, 1px `--rule` below, 14px, one line: **Test version:** readings are
made by AI and not yet checked by a person. Nothing else goes in it.

### Masthead (site header)
Wordmark left (Serif 600, 24px), nav right ("Leaderboard", "How we score"), 15px 500. The current
page gets `aria-current="page"` and a 2px ink underline flush with the header's 1px rule. In the
tester frame the wordmark slot reads a neutral name (the reference uses "Terms readings").

### Leaderboard top
h1, one lede sentence group, then the tools row: Find (underlined search input), Show (All
documents, Terms, Privacy policies), View (Ranked, By company), Order (Highest scores first, Lowest
scores first), and "Download as CSV" as the only plain link. Switches are text buttons with
`aria-pressed`; the pressed one gets a 2px ink underline. No pills, no boxes.

### Leaderboard table: the collapsed row
A real `<table class="board">`, `table-layout: fixed`, sticky column heads. **A row shows only the
rank, the document (company plus title) and its scores.** Columns: Rank (80px, numeral right
aligned), Document (38%), Protection (the rest: figure in a 62px slot, then a long bar), Clarity
(96px, team frame only, plain 17px `--ink-2` number, no bar), and a 52px slot for the chevron.
Phone: 40 / auto / 76 / 52 / 22, the name on two lines (company, then title), no bars.

- The rank and the Protection figure are the largest things in the row by a clear margin.
- Protection bar: 12px high, `--ink` fill on `--track`, width = score % drawn in the markup (no
  grow animation). A 2px median tick sits in each bar, outlined in `--paper`.
- The median: one 1px ink hairline at 45% opacity runs down the Protection column, behind the
  bars, through ranked rows only (never through dividers or unranked rows). Its label
  "Median 34.5" sits in the column head beside a short tick.
- Protection head is a sort button ("Protection ▼") with `aria-sort` on the `th`; it flips the
  order like the Order switch.
- Hover tints the row `--paper-2`; the cursor is a pointer over the whole row.

### Leaderboard table: the open row
A click or tap anywhere on a row opens it in place; so does the row's button. The document name
**is** that button: `<button class="rowb" aria-expanded="false" aria-controls="det-{key}">`. The
rest lives in the next `<tr class="det" id="det-{key}" hidden>` with one cell spanning all columns
(5 in the team frame, 4 for testers). Opened, it shows, aligned to the document column:

- left (270px): "**{n} of 8 points found**", "Version dated {date}", the change since the last
  version ("▼ Protection down 7 since the version dated 4 August 2025, on disputes." in 600 ink;
  "Protection unchanged since the version dated {date}."; "First version we read."), then
  "Read the full reading" linking to `#doc/{key}`;
- right: the 8 point marks as a quiet strip (8 equal cells between two 1px rules; mark 17px in
  `--ink-2`, then "1 AI training" at 13px), each a link to `#doc/{key}/{point}`, then the key.

Behaviour: one row open at a time (opening one closes the other); the row you chose keeps its
place on screen; the open row and its detail share the `--paper-2` tint; the chevron turns 180°;
Escape inside an open row closes it and returns focus to its button; an open row stays open
through a filter or a flip while it is listed. Phone: the strip becomes two columns (one under
340px), the key one item per line.

### Unranked rows and dividers
A divider is a `<tr class="divider">` whose `th` spans the row: Serif title ("Not enough found to
rank", or a company name in By company view) and one 14.5px line under it, closed by 1px ink. An
unranked row has no rank (screen reader text "Not ranked"), no bar, and its figures in Public
Sans 400, 22px, `--ink-3`. It must never look like a low score.

### The marks and the key
Five shapes in a 16 by 16 sprite (`<symbol>`s at the top of `<body>`), coloured by `currentColor`
in the slate ink. Read from most to least for you:

| Mark | Shape | Words |
|---|---|---|
| `C` | Filled square, 13 by 13 | Commits for you |
| `CC` | Outlined square, bottom half filled | Commits for you with conditions |
| `N` | Short horizontal bar, 10 by 2.25 | No commitment |
| `R` | Outlined square, 2px stroke, empty | Reserved by the company |
| `X` (data code only) | Empty circle, r 5.6, 1.5px stroke | We didn't find this in the document. |

The key (`ul.legend`) lists all five with their words, the circle with the full sentence. Where
space allows (key, document page group heading, the method page) the circle always has its words
beside it. Where it does not (the 8 cell strip, the sticky index), the link's `aria-label` says
"{n}. {Point}: We didn't find this in the document." Marks are always `aria-hidden`; meaning
comes from text.

### Score block (document page)
`.band`: 2px ink above, 1px rule below, two columns (1.45fr and 1fr, stacked on phone). Left:
"Protection", its caption "What this document commits to, on our 8 points", the big figure with
"out of 100", the bar with the median tick, one caption "The tick marks the median of ranked
documents, 34.5.", then Clarity as one plain line (team frame only): "Clarity **79** out of 100.
How clearly it is written." Right: "Rank", "Ranked by Protection only", the rank figure, the tie
line if any, then the change line. Never three equal stat panels. An unranked document shows its
figure in `--ink-3`, no bar, "Not ranked" and the reason.

### Document page
Order: back link, dateline ("Version dated **{date}**. Read on {date}. {words} words, about {n}
minutes to read."), title, reading note, score band, "{n} of 8 points found." with "Select a point
to read it.", the sticky point index (8 cells: mark, number, short name; current point gets
`aria-current="location"` and a 4px ink underline), then "The 8 points" grouped by label with what
the company keeps first: Reserved, No commitment, with conditions, Commits for you, then not
found. Then Clarity measures (team only), versions read, about this reading.

**A finding** (`li.finding.cols`): margin column has the number and point name (19px 650), the
label with its mark, "What it says", the "It says ..." sentence (16.5px), any "Changed in this
version." note (2px ink left rule) and any "Corrected on {date}". The reading column holds the
quote: Serif, opening quote mark hung in the margin in `--ink-3`, the label's exact words in the
pink highlight, then the section reference (500) and "See it in the document" (link to the
archived dated copy at that section). Reserved and No commitment quotes are set lg, the others md.
Not found points are one compact line each under the circle heading.

The point preview (`.peek`): on hover or focus of a mark, with a fine pointer only, a 390px panel
with a 1px ink border and a flat 5px offset shadow in `--edge` shows the label, "What it says" and
the quote. Never on touch.

### Lines that moved a score
Under the leaderboard: newest version where a label changed leads with an xl quote, the rest md.
Each: "Version dated {date}", the document, "▲/▼ Protection up/down {n}, from {a} to {b}, on {point}.",
the new label, "Before, this point read {old label}." All movements share one weight.

### How we score (method page)
Title, one lede line, then rows on the margin and reading grid, first row opened by 2px ink:
Protection (the 8 points in a two column numbered list), The labels (the key list, each mark with
its words and one line of meaning, a 2px ink rule before the not found row), Reading a finding (a
live finding as the example), Clarity (team only), The ranking, What a reading is, Corrections.

### Footer
2px ink rule above, "Made by Regal Pines" in 650 ink, footer nav, 15px. The reference also carries
a placeholder data line and the frame switch; real pages do not.

## 6. Frames: team and tester (earlier site only; not used in this build)

`<html data-frame="team|tester">`, set before first paint. CSS:
`:root[data-frame="tester"] .team{display:none}` and the reverse for `.tester`. Mark as `.team`:
the name "TermsRank" (wordmark and `<title>`), the Clarity column, Clarity lines, the Clarity
section and method row, any sentence that mentions Clarity. Give each such sentence a tester
twin where needed (the lede: "Each document gets a Protection score out of 100, for what it commits
to on our 8 points."). The table's open row span follows the visible column count.

## 7. Accessibility

- Contrast (light / dark), measured: ink on paper 13.9 / 14.9; ink-2 8.5 / 10.2; ink-3 5.3 / 6.6
  (4.8 / 5.9 on `--paper-2`); ink on the pink highlight 9.8 / 7.2. Keep every text pair at 4.5 or
  more; never put `--ink-3` text on anything darker than `--paper-2`.
- Focus: `:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px }` everywhere. Marks
  in the strip and index show the ring on the mark.
- The expandable row: a real `<button>` with `aria-expanded` and `aria-controls`, reached by Tab,
  toggled by Enter or Space; the detail row uses `hidden`; Escape closes and returns focus. Never a
  clickable `<tr>` alone.
- The table keeps a screen reader `<caption>` saying how it is ranked; the Protection head carries
  `aria-sort`; bars are `role="img"` with "Protection {n} out of 100"; tied ranks read ", a shared
  place".
- Switches use `aria-pressed`; nav and index use `aria-current`; the document title takes focus
  when a document page opens (`tabindex="-1"`), and a jumped to point takes focus on its heading.
- `prefers-reduced-motion`: no transitions or smooth scrolling. Nothing animates in.
- Touch targets: a whole row is the target on the leaderboard; the strip links in an open row are
  at least 36px tall on phone.

## 8. Never use

- Gradients (the highlighter's flat `linear-gradient` fill is the only gradient syntax allowed).
- Glass, blur, frosted panels, translucent overlays.
- Pills everywhere: rounded chips, tags, badges, capsule buttons or toggles.
- Card grids, KPI card rows, three equal stat panels, boxed tiles.
- Blobs, decorative shapes, illustrations, icons beyond the five marks, the chevron and the ▲▼
  change triangles.
- Image generation, stock photos, AI art, logos of companies, any external image.
- Colour beyond the ink scale and the one pink. No red, green, amber or traffic lights.
- An X, cross, strike, slash or warning glyph on any mark; seals, badges or "verified" looks.
- Drop shadows (except the point preview's flat offset), rounded cards, animated or growing bars,
  counting numbers, a combined score.

## 9. Before you ship a page

1. Check at 1280px and 375px, in light mode: no sideways scroll.
2. Search the copy for the never list, for dashes, and for "then clarity".
3. Every finding starts "It says"; every quote has "See it in the document"; every not found
   circle has its words or an `aria-label` with them.
4. The banner, the reading note and the corrections line are on every document page.
