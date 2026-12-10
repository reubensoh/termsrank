# TermsRank

Nobody reads the terms. TermsRank does, then ranks them. Built at Supabase Builder Day Singapore, 10 December 2026.

Paste a link to a terms of service or privacy policy. The app fetches the page once, asks Claude eight fixed questions, keeps only quotes it can find word for word in the text, and saves the answers. Scores are worked out from the saved labels and shown in a league table.

## Supabase

- **Database**: documents, points and private fetched texts, with row level security.
- **Auth**: email and password sign-in. Signed-in people get three readings a day.
- **Realtime**: the result page updates itself when a reading finishes.

## Run it

Copy `.env.example` to `.env.local`, fill it in, then `npm run dev`.
