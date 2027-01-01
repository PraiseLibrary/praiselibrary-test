# Praise Library: web front end

The new front end for [praiselibrary.com](https://praiselibrary.com), replacing the Bubble app in stages.
The plan and the reasons for each choice are in the project doc `claude/architecture-review-2026-11b.md`.

**Status: migration step 2, the song site.** Every song, book and Bible-chapter page, at the same addresses as
the old song site (`songs.praiselibrary.com`), with the floating player, live search and the full song page.
It is live at `songs.praiselibrary.com` on GitHub Pages, so every push to `main` goes straight to visitors.

## Stack
- React 19 with React Router 8 in framework mode, pre-rendered to static HTML files (`ssr: false` plus `prerender`).
- Supabase stays the database. `npm run data` downloads the public views into `data/cache/` before each build
  (GitHub Actions does this daily); every page is then pre-rendered from that data (`app/data/db.server.ts`).
  Search runs live in the browser through the same Supabase function the Bubble site uses (`cm_search_songs_v3`).
- Hosted on GitHub Pages (`songs.praiselibrary.com`), and on Cloudflare Pages for `praiselibrary.com` from launch day (see "Publishing to Cloudflare").

## How the player stays alive
`app/player/cmplayer.js` is the Bubble player script, almost unchanged. It builds its own element on
`document.body` once (`initPlayer()` in `app/root.tsx`). React never renders it, so moving between pages can't
rebuild its iframe or audio element. Pages call `window.CMPlayer.load({ url, title, sub, href })`.

## Commands
```sh
npm ci
npm run data            # download song data from Supabase (or: npm run data:fixture for the offline sample)
npm run dev             # local development
npm run build           # pre-render every page into build/client, plus sitemap.xml, robots.txt and llms.txt
npm run check:pages     # after a build: every page, link, reading and playlist recording
npm run check:browser   # after a build: uses the site in Chrome as a visitor would
# As the test copy: BASE_PATH=/praiselibrary-test/ NOINDEX=1 npm run build
```
Pushing to `main` deploys to GitHub Pages (`.github/workflows/deploy-pages.yml`).

## Checks before every publish
Each push and each daily update runs both checks above between building and publishing. If one fails, nothing is published, the
site stays as it was, and GitHub emails whoever is watching the repository. The failed check's name is in the run's log.
`tests/browser.mjs` stands in for the database and the players, and picks its songs from the day's data, so neither an outage
elsewhere nor a change to the library should fail it. When adding a feature, add a check for it there.

## Test copy, then the site
The same code lives in two repositories:

| Repository | Address | For |
|---|---|---|
| `praiselibrary-test` | https://praiselibrary.github.io/praiselibrary-test/ | Trying changes. Always `noindex`, no analytics, no play counts |
| `praiselibrary-web` | https://songs.praiselibrary.com | The live site |

1. Bring the test copy up to date with the site first, in case something changed there: merge `praiselibrary-web`'s `main`.
2. Push the change to `praiselibrary-test` and check it there.
3. When Josh says "publish", push the same commits to `main` of `praiselibrary-web`.

Nothing needs editing on the way across: the workflow chooses the address from the repository's name.
Both read the same Supabase database, so a change to songs, links or database functions reaches both at once;
only the code is tested separately. "Edit Home text" on the test copy edits the test copy's `content/home.txt`.

## Faster starts
Play buttons carry `data-warm="<address>"`; `app/lib/warmup.ts` connects to that host on hover, touch or focus.
Add the attribute to any new Play button.

## Addresses (must not change)
`/song/<slug>/`, `/books/<key>/`, `/bible/<chapter>/`, `/bible/`, `/songs/`, `/`. Slugs never change once public.
Albums and composers: `/albums/<id>-<name>/`, `/composers/<id>-<name>/`. The id is what counts: if a name is corrected,
the old address finds the new one through `ids.json`.
Also `/about/`, `/privacy/`, `/playlists/` (browser-only) and `/search/`; the last two are not in the sitemap.

Old Bubble links (`/?view=detail&song=3`, `?view=book&coll=4`, `?view=browse&…`, `/browse`, `/my-library` …) open the matching
page here: rules in `app/lib/oldLinks.ts`, old page names in `app/lib/oldPages.ts`. The live build also writes the page names as
`_redirects` for Cloudflare Pages.

## Publishing to Cloudflare
Every publish of `praiselibrary-web` also builds the site for `praiselibrary.com` and sends it to the Cloudflare Pages project
`praise-library` (`scripts/cloudflare.mjs`, which creates the project the first time and checks the result). It needs two repository
secrets, `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages, Edit) and `CLOUDFLARE_ACCOUNT_ID`; without them it is skipped.
- Before launch that build is only at `praise-library.pages.dev`: hidden from search engines by `_headers`, and nothing is counted there,
  because visits and plays are counted only at the build's own address (`counting()` in `app/site.ts`).
- Launch is adding `praiselibrary.com` to the project in Cloudflare. No code changes. Then run the workflow by hand with "announce" ticked
  to send every page to Bing.
- The project must not have Cloudflare's Email Address Obfuscation on: it rewrites the contact address inside the pages, which breaks them.

## Telling search engines
After each deploy, `scripts/indexnow.mjs` compares the words on every page with the version that was live before (`page-hashes.json`)
and sends the addresses that changed to IndexNow (Bing and others; Google uses the sitemap). The test copy only reports the number.
The key in `public/<key>.txt` is public by design.

Nothing is sent for an address that shows another website or forwards elsewhere. `HOSTING` in the workflow is the name shown on the
Privacy page; it is GitHub Pages unless set.

## Saved in the visitor's browser
Read and write it only through `app/lib/storage.ts`, and check the shape of whatever comes back: the Bubble site used some of
the same keys with a different shape (song ids as text), and visitors still have those. Playlists are in `app/lib/playlists.ts`,
Recently viewed in `app/lib/recent.ts`. Song details come from `search-index.json`, never from the database.

## Features and where they live
- Search: boxes show a quick list as you type; Enter or "See all results" opens every match at `/search/?q=` (`app/routes/search.tsx`).
- Browse filters (book, theme, Bible book, resource type, playable): `app/routes/songs.tsx`, kept in the address.
- Playlists (browser only): `app/lib/playlists.ts`, saved as ids and dates only (`pl_lists_v2`), in the form of the database's
  "Playlists" and "Playlist Songs" tables, ready for accounts. Lists in the older form (`pl_lists_v1`, also used by the Bubble
  site) are copied across the first time and never changed. Recordings are looked up in `recordings.json`. Queue `app/lib/queue.ts`.
  Which sites each song is on (the icon columns) and how to make the playlist there: `app/lib/playlistLinks.ts`,
  `app/components/ExportPlaylist.tsx`, data built by `app/lib/exportData.ts`.
- Song page resources (`app/components/SingPanel.tsx`): the title opens the link; "From …" opens the web page the link was
  found on (`"Source Pages"` table in Supabase, through `v_song_resources.source_page_*`).
- Daily readings (`readings.json`, the whole year's plan): `app/lib/readings.ts`; which songs go with each: `app/lib/readingSongs.ts`.
- Home's "Recently added" and "Popular" lists are fixed at each daily build (`home_lists.json`).
- Health reports (load times and errors, nothing about the visitor): `app/lib/health.ts` → Edge Function `cm-perf` → tables
  `cm_admin.perf_visits` and `perf_errors`, shown on the "Site health" dashboard. Reports from the test copy are marked `test`.
- Fonts are in `app/fonts` (never from Google), saved for offline use with the app's files.
- Song for the day and "Discover another song" (`discover.json`, kept for the browser tab): `app/lib/discover.ts`.
- Lyrics: only songs cleared for display (`cm_lyrics_cleared_songs()`, then `cm_song_lyrics`) are downloaded and shown.
- Contact card in the footer, with who to ask about each book: `app/components/ContactCard.tsx`.
- About: all wording is in `content/about.txt` (the Supabase table `Info Entries` is no longer read). Song for the Day: chosen at each daily build.

## Rules
- "Edit ... text" links are for the test copy only, never the public site. Use `app/components/EditText.tsx`, which
  shows them only when `NOINDEX` is set; the page checks stop the site publishing if one gets through.
- Never commit keys or secrets. Supabase's public (publishable) key may be used in the browser; anything else
  stays in Supabase Edge Function secrets.
- Keep song addresses stable: `/song/<slug>/`. Slugs never change once public.
- Design tokens are in `app/app.css`: navy `#1f2a54`, gold `#c99a37`, paper `#faf6ee`, terracotta `#b9502f` for small touches,
  Cormorant Garamond for headings and Inter for everything else (the "Illuminated" look, 26 Dec 2026). Use the `--cut-*`
  shapes for buttons and pictures, and `app/components/Icons.tsx` for icons.

## Pictures on Home
- Topics: `public/topics/<slug>.webp`, 374 x 340 with a see-through background; the list and links are in `app/lib/topics.ts`.
  The December 2026 pictures are placeholders. To swap in a painting, replace the file and keep its name.
- The tiles stay cream in dark mode, because the pictures are painted on white paper.
