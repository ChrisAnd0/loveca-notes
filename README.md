# Loveca Notes

An English-language card database and deckbuilder for the **Love Live! Series
Official Card Game** (Bushiroad). The game is currently Japan-only with no
widespread English translation — this project scrapes the official card list,
adds English translations, and provides a database/deckbuilder for the
English-speaking player community.

Unofficial fan project, not affiliated with Bushiroad.

## Tech Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Supabase (Postgres + Auth + Storage)

## Getting Started

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Database

Schema lives in `supabase/migrations/`, applied to the hosted project with the
Supabase CLI. The CLI targets a local database by default, so pass `--remote`:

```bash
npx supabase migration list --remote        # what is applied
npx supabase db push --remote --dry-run     # preview pending migrations
npx supabase db push --remote               # apply them
```

## Accounts and Admins

Sign-in is Supabase Auth with Discord. The Discord application's OAuth2
redirect is `https://<project-ref>.supabase.co/auth/v1/callback`. Supabase's
Redirect URLs (Authentication > URL Configuration) must include
`http://localhost:3000/**` and `https://www.lovecanotes.com/**` (the site is
served from www; the bare domain redirects there).

Only admins can edit translations. Postgres enforces this (RLS policies that
call `is_admin()`, migration 0010), so hiding admin pages is only cosmetic. To
make someone an admin, add their user id (Authentication > Users) to the
`admins` table.

```bash
npm run test:rls   # verify the write rules as signed-out, non-admin and admin users
```

`test:rls` creates and deletes a throwaway email/password user, so keep the
Email provider enabled in Supabase.

## Card Data

Card data comes from the official card list's JSON API
(`llofficial-cardgame.com`), via the scraper in `scripts/scrape/`:

```bash
npm run scrape -- --dry-run --expansion=BP01   # fetch one expansion, print a sample, write nothing
npm run scrape -- --expansion=BP01             # scrape one expansion into Supabase
npm run scrape                                 # scrape every expansion (~20 minutes)
npm run scrape:check                           # verify the database against the site
```

- Requests are spaced 400ms apart, and temporary errors are retried.
- Rescraping is safe: it updates rows by card number and never touches
  translations. Those live in `card_translations`, one row per card-number stem
  (the card number minus its rarity, shared by parallel prints). A trigger
  creates the row, as `untranslated`, when a new stem's first card is inserted.
- Values the scraper doesn't recognize (a new icon, a new heart color) print a
  ⚠ warning and are stored as null. Add them to the mapping tables in
  `scripts/scrape/parse.ts`.
- Known data-entry errors on the official site are fixed by `SITE_CORRECTIONS`
  in `parse.ts`.
- `SCRAPER_CONTACT` in `.env.local` (optional) adds a contact address to the
  scraper's User-Agent.

## Status

The card data pipeline is done: every card from the official card list is in
the database. Next up is the card database/browser, then the deckbuilder,
accounts and sharing/export.
