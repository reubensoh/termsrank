# Working in this repo (TermsRank, Regal Pines)

Every Claude session that opens this repo reads this file, whatever account it runs on. Follow it exactly. If anything
here conflicts with what a person asks you, stop and ask them. Also read `AGENTS.md`: this is a recent Next.js, and its
own docs live in `node_modules/next/dist/docs/`.

This repository is public. Write nothing here that you would not show a stranger.

## Who does what
- **The PO** (the product owner, Reuben) owns every product decision and signs every word a visitor sees.
- **The lead** (a Claude session the PO runs) writes the briefs, reviews every pull request and is the only one who
  merges. Nothing merges without the lead's review, and nothing deploys without the PO's yes.
- **Contributors** (each on their own Claude seat) work from GitHub issues and send pull requests against `main`.
  You never merge, even where GitHub would let you.

## Branches and deploys
- **`main` is production.** Every merge to `main` deploys https://termsrank.vercel.app. A ruleset requires a pull
  request and blocks force pushes and deletion.
- **Your branch:** `<your-github-username>/<issue-number>-<short-name>`, off the latest `main`.
- **Every branch pushed here gets a Vercel preview.** Treat a push as showing your work to the team.

## The workflow (contributors)
1. **Your brief is a GitHub issue.** Read the whole issue, every comment included, before you start.
2. **Open a draft pull request early,** after your first useful commit. Target `main` and link the issue
   ("Closes #N"), so the lead can see the direction before you finish.
3. **Before every push, re-read the issue.** If it has an "Update" comment newer than your last read, follow it
   first. If the update changes work you have already done, say so in a pull request comment.
4. **When you stop for the day,** add a handoff comment to the pull request: what's done, what's next, open questions.
5. **When it's done,** fill in the pull request description, mark it ready for review, and answer review comments
   there. The pull request is the only channel: the lead can't message your Claude session directly.

## Checks (required before you ask for review)
- On a fresh clone, run `npx next typegen` once, so the route types exist.
- `npx tsc --noEmit` stays clean.
- `npm run lint` stays clean.
- `npm test` passes. The tests run offline, with every outside call faked.
- **Every changed behaviour gets a test that pins it.** Many tests pin words: never move a pin without saying so in
  the pull request.

## Words visitors see
- **New and changed words go in `lib/copy.ts`.** Some older lines still sit in the pages; they follow the same rules.
- **A line marked "Signed by the PO" is fixed, word for word.** A new or changed line is a placeholder until the PO
  signs it. Mark it with a comment: "PENDING the PO's signature".
- **British spelling, plain words.** At most 10 words a sentence; count them with a command, not by eye. No dashes
  (— or –). No reassurance lines.
- **Never use:** worst, bad, dangerous, red flag, avoid, unsafe, safe, trust, badge, seal, certified, approved,
  verified, meets the standard. Never invite a company to display its score.
- **A finding says what the document says,** never what the company does, with no adjective about the company.

## Readings and scores
- **The reading prompt is in `lib/reading.ts`.** A change to the prompt, the eight questions or what a label means
  needs the PO's yes and a legal read **before** it is built. A prompt change makes every reading stale: say so.
- **Labels are stored; scores are computed** in `lib/questions.ts`. Never change the marks or the weights without the
  PO's numbers, and change the method page (`app/method/page.tsx`) in the same pull request.
- **New readings stay off** (`READINGS_ENABLED`) until the PO says otherwise. Readings cost money. Never run one
  unless your brief says so.
- **Gambling and Government documents are public** (the PO, 14 Dec). The reader tags betting, casino and lottery
  businesses as Gambling. Only a person sets Government. A document waiting for a person to sort it (Held) stays
  hidden from the public and out of every count.

## Fetching
- Before reading, `lib/fetch-doc.ts` checks robots.txt and the page's `tdm-reservation` signal. **When a site refuses
  an automated fetch, stop.** Never try another route to the same page.

## Data
- **Never commit fetched text,** a company's full document, or any reading's stored text.
- **No personal data** in the repo, tests or fixtures, and never in front of an AI. Fixtures use made up values.
- **Nothing new is sent off the server** to a new service unless the brief says it has been cleared.

## Design
- Use the `termsrank-design` skill in `.claude/skills/`. For words, `lib/copy.ts` always wins over the skill.

## Never
- Never push to `main`, merge, force push, or delete branches that aren't yours.
- Never deploy, or change Vercel, Supabase or GitHub settings.
- Never commit or print secrets: `.env*` files, keys, tokens, passwords. Never run `vercel env pull`.
- Never commit internal notes, handovers or legal advice. This repo is public.
- Never guess a time in a note: paste the output of `date`.
