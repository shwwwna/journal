# journal.bysnstudio.com

A private daily journal for an Orthodox Christian rule of life. The morning page covers thanksgiving, a word for the day, one virtue, priorities and well-being. The evening page covers thanksgiving, progress, examination and entrusting, closing with the Jesus Prayer. Below both, two folded sections hold counsel for the year and crisis helplines (check the numbers now and then). It has a habit tracker (daily, weekly, monthly, quarterly and yearly checklists) whose list you can edit, with set weekdays, counts, skips, a history of the last few weeks, and links to the journal's prayer checkboxes. It opens on “Minimum”, a short list of the daily habits to keep on any day; Edit there chooses which, and ticks are shared with Daily. Its “90 days” view is a plan with its own short list of daily habits: small versions that count on a hard day, a tracker of thirty days at a time, three phases, notes on who you are becoming and your habit cues, and overall progress. The bottom bar has three tabs: Journal, Habits and Past. Journal opens on the morning page from 4:00 and the evening page from 15:00, and you can switch at the top of the page. A day runs from 4:00 to 4:00, for the journal and habits alike, so writing after midnight stays with the evening before. Past has a month calendar showing which mornings and evenings were written, opens each day in place to read, and searches every entry; backup and restore are there too. An optional account syncs entries and habits across devices. No analytics, works offline after the first visit.

Entries are kept only in the browser's `localStorage` (key `orthodox-journal-v1`), one object per day keyed `YYYY-MM-DD`. Without an account nothing is sent anywhere. Habits (the list and the ticks) are kept under `orthodox-journal-habits-v2`; `src/scripts/habit-store.js` describes the format. Ticks are keyed by period (`2026-12-21`, `2026-W52`, `2026-12`, `2026-Q4`, `2026`) and habit id, and an id never changes once made. The 90-day plan is kept in the same place: its habits are ordinary ones with period `p` (`h` for the hard-day versions), and its first day, name and notes are under `plan`. Backups include habits under `_habits2`. The first version's `orthodox-journal-habits-v1` (and `_habits` in older backups) is still read once, to carry old ticks over. Don't rename those keys or the field ids in `src/scripts/journal.js`, or people's existing entries will disappear from view.

Built with Astro (static output), served by Cloudflare Workers static assets. It shares its look with [depressed](https://github.com/shwwwna/depressed): `src/styles/tokens.css` and `base.css` are copied from there unchanged, and the sky photo is the same.

## Run it

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # writes dist/, including dist/sw.js
npm run preview    # serve the build (the service worker is skipped on localhost)
npm run icons      # regenerate public/icons and the favicons
npm run og         # regenerate public/og.jpg, the link-preview image, from real screens (needs Chrome)
```

## Where things are

| What | Where |
|---|---|
| The page and its questions | `src/pages/index.astro` |
| Saving, dates, backup | `src/scripts/journal.js` |
| Past tab: calendar, reading, search | `src/scripts/past.js` |
| Habits tab, with the 90-day plan | `src/scripts/habits.js` |
| Habit data, built-in list, merging (page and server) | `src/scripts/habit-store.js` |
| Top bar, fixed sky, footer, dark-mode toggle | `src/layouts/Base.astro` |
| Styles | `src/styles/site.css` (on top of `tokens.css` and `base.css`) |
| Offline | `src/sw.template.js`, filled in by the integration in `astro.config.mjs` after each build |
| Accounts and sync API (`/api/*`) | `src/worker.js` (server), `src/scripts/sync.js` (browser) |
| Security headers | `public/_headers` |

## Deploy

Pushing to `main` deploys through `.github/workflows/deploy.yml`, which needs two repository secrets: `CLOUDFLARE_API_TOKEN` (a token with Workers Scripts edit permission on the account) and `CLOUDFLARE_ACCOUNT_ID`. To deploy by hand: `npm run deploy`.

Sync stores accounts (PBKDF2-hashed passwords), sessions and each person's journal in the KV namespace bound as `JOURNAL`. Once per account: `npx wrangler kv namespace create JOURNAL`, then put the printed id in `wrangler.toml`. When both devices change the same day, the newer edit wins. Habits merge one tick, one habit and one plan field at a time, so ticks made on two devices both survive. Pages still on the first version sync habits as one set (`habits`, `ht`); the server keeps that alongside, and newer pages fold it in.

`wrangler.toml` binds the custom domain `journal.bysnstudio.com`, on the same Cloudflare account as verses and depressed.
