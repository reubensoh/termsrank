# Contributing to TermsRank

A short guide for people who send changes. The rules your Claude session follows are in `CLAUDE.md`.

## Before you start
1. **The PO gives you access** to the repository on GitHub.
2. **You get no keys or settings,** and you need none: the checks and tests run offline.

## Set up
```bash
git clone https://github.com/reubensoh/termsrank.git
cd termsrank
npm ci
npx next typegen
npx tsc --noEmit
npm run lint
npm test
```

The local site (`npm run dev`) and the Vercel previews need the project's keys. Contributors do not get them, and
previews do not have them, so pages there show errors. Check your change with the tests, and with screenshots
the lead takes for you.

## Using Claude Code
- Use your own Claude seat. Open the repo in Claude Code, and it reads `CLAUDE.md` and the design skill
  (`.claude/skills/termsrank-design`) by itself.
- Never paste a company's full document, anything from `/admin`, or anyone's personal details into a chat.

## How a change lands
1. Pick up an issue. The issue is your brief.
2. Branch: `<your-github-username>/<issue-number>-<short-name>`, off the latest `main`.
3. Open a draft pull request against `main` after your first useful commit.
4. Run the checks above, then mark it ready for review.
5. The lead reviews it. Changes to words, data or scoring also go to the PO, and some need a legal read.
6. The lead merges it on the PO's yes. A merge to `main` deploys the live site.

Add screenshots to the pull request at 1280, 900 and 375 pixels wide for any change you can see.

## Questions
Ask in the pull request or the issue. That is where the lead reads.
