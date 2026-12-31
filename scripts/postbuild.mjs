// Runs after `react-router build`:
//  1. Moves pre-rendered pages out of build/client/<basename>/ when a basename is set (GitHub Pages
//     preview), and turns the SPA fallback into 404.html.
//  2. Writes sitemap.xml, robots.txt and llms.txt from the pages that were actually built.
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { orderKeys, sourceKey } from "../app/lib/sources.ts";
import { PLAYLIST_TYPES, playlistPicks } from "../app/lib/playlistPick.ts";
import { songLinks } from "../app/lib/exportData.ts";
import { bookKey } from "../app/lib/format.ts";
import { OLD_PAGES } from "../app/lib/oldPages.ts";

const base = (process.env.BASE_PATH || "/").replace(/^\/|\/$/g, "");
const SITE = (process.env.SITE_URL || "https://songs.praiselibrary.com").replace(/\/$/, "");
const NOINDEX = process.env.NOINDEX === "1";
const client = "build/client";

// 1. Flatten
if (existsSync(join(client, "index.html")) && existsSync(join(client, base || "__none__"))) {
  renameSync(join(client, "index.html"), join(client, "404.html"));
} else if (!base && existsSync(join(client, "__spa-fallback.html"))) {
  renameSync(join(client, "__spa-fallback.html"), join(client, "404.html"));
}
if (base && existsSync(join(client, base))) {
  cpSync(join(client, base), client, { recursive: true });
  rmSync(join(client, base), { recursive: true, force: true });
}

// 1b. Data files for addresses that end in "/". React Router asks for "<page>/_.data" when the address has a
//     trailing slash (every page opened directly or from Google, and links like /songs/?theme=), but
//     pre-rendering only writes "<page>.data". Without a copy, Back to such a page shows "not found".
let dataCopies = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== "assets") walk(p); continue; }
    if (!name.endsWith(".data") || name === "_.data") continue;
    const folder = join(dir, name.slice(0, -5));
    if (existsSync(join(folder, "index.html")) && !existsSync(join(folder, "_.data"))) {
      cpSync(p, join(folder, "_.data")); dataCopies++;
    }
  }
})(client);
console.log(`postbuild: ${dataCopies} trailing-slash data files`);

// 1c. Offline: list every app file for the service worker to save at install, and stamp the worker with a
//     hash of that list so each deploy with new code installs a fresh worker (and drops the old files).
{
  const files = (dir) => (existsSync(join(client, dir)) ? readdirSync(join(client, dir)).sort().map((f) => `${dir}/${f}`) : []);
  const pictures = [...files("brand"), ...files("topics"), ...files("icons/sources").filter((f) => f.endsWith(".png"))].filter((f) => !f.endsWith("share.png"));
  const assets = [...files("assets"), ...pictures];
  writeFileSync(join(client, "asset-list.json"), JSON.stringify(assets));
  // Pages saved for offline use: the page itself, its data for in-app links ("songs.data") and for addresses ending
  // in "/" ("songs/_.data", used by Back). Search and Playlists have no data file. A new book on the shelf joins by itself.
  const OFFLINE_PAGES = ["", "songs", "search", "bible", "albums", "playlists", "about", ...JSON.parse(readFileSync(join("data/cache", "books_home.json"), "utf8")).map((b) => `books/${b.key}`)];
  const saved = OFFLINE_PAGES.flatMap((p) => (p ? [`${p}/index.html`, `${p}.data`, `${p}/_.data`] : ["index.html", "_.data"]))
    .filter((f) => existsSync(join(client, f))).map((f) => f.replace(/(^|\/)index\.html$/, "$1"));
  const sw = join(client, "sw.js");
  if (existsSync(sw)) {
    const { createHash } = await import("node:crypto");
    const build = pictures.reduce((h, f) => h.update(readFileSync(join(client, f))), createHash("sha256").update([...assets, ...saved].join("\n"))).digest("hex").slice(0, 10);
    writeFileSync(sw, readFileSync(sw, "utf8").replace("__BUILD__", build).replace('"__PAGES__"', JSON.stringify(saved)));
    console.log(`postbuild: service worker build ${build}, ${assets.length} app files, ${saved.length} page files`);
  }
}

// 2. Sitemap from the built pages
const pages = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== "assets") walk(p); }
    else if (name === "index.html") pages.push("/" + relative(client, dir).split("\\").join("/"));
  }
})(client);
const order = (u) => (u === "/" ? 0 : u === "/songs" ? 1 : u === "/bible" ? 2 : u.startsWith("/books/") ? 3 : u.startsWith("/bible/") ? 4 : 5);
pages.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
const PRIVATE = new Set(["/playlists", "/search"]); // pages with nothing of their own to index
const urls = pages.filter((p) => !PRIVATE.has(p)).map((p) => (p === "/" ? "/" : `${p.replace(/\/$/, "")}/`));
writeFileSync(join(client, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE}${u}</loc></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(client, "robots.txt"), NOINDEX ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

const read = (n) => JSON.parse(readFileSync(join("data/cache", `${n}.json`), "utf8"));
const songs = read("songs").length;
const resources = read("resources").length;
const books = read("books_home").filter((b) => urls.includes(`/books/${b.key}/`));
const titles = new Map(read("books").map((b) => [b.id, b.title]));
writeFileSync(join(client, "llms.txt"), `# Praise Library

> Praise Library is a free online library of Christadelphian song resources: ${songs} hymns and worship songs from the Green Hymn Book, the Purple, Orange and Blue Worship Books and Praise the Lord, with ${resources.toLocaleString("en")} links to recordings, videos, backing tracks, piano-only tracks, sheet music and lyrics, and the Bible passages each song draws on. It links to resources hosted by their owners and does not host audio. Each song page has a built-in player.

## Browse
- [All songs A–Z](${SITE}/songs/)
- [Songs by Bible chapter](${SITE}/bible/)
${books.map((b) => `- [${titles.get(b.id)}](${SITE}/books/${b.key}/)`).join("\n")}

## Contact
- contact@praiselibrary.com
`);
// Old Bubble links use song ids (?view=detail&song=123); Home turns them into /song/<slug>/ with this map.
writeFileSync(join(client, "song-ids.json"), JSON.stringify(Object.fromEntries(read("songs").map((x) => [x.id, x.slug]))));
// Search index for the phone: lets search answer instantly and with no signal. The database search
// (typos, synonyms) improves on it when it answers. Short keys keep it small (about 60 KB compressed).
{
  const songsRaw = read("songs"), cards = new Map(read("cards").map((c) => [c.id, c]));
  const bookRows = read("books"), home = new Map(read("books_home").map((h) => [h.id, h]));
  const bookName = new Map(bookRows.map((b) => [b.id, { key: home.get(b.id)?.key || bookKey(b), title: b.title, short: b.short_name || b.title }]));
  const entries = new Map();
  for (const sb of read("song_books")) {
    const b = bookName.get(sb.book_id);
    if (!b) continue;
    if (!entries.has(sb.song_id)) entries.set(sb.song_id, []);
    entries.get(sb.song_id).push(`${b.key}:${sb.song_number ?? ""}`);
  }
  const art = new Map(read("art").map((x) => [x.id, x.image_url]));
  const sources = new Map(); // where each song can be heard (its source icons)
  for (const r of read("resources")) {
    if (r.section !== "Listen" || !r.external_link) continue;
    if (!sources.has(r.song_id)) sources.set(r.song_id, []);
    sources.get(r.song_id).push(sourceKey(r.source, r.external_link));
  }
  const index = songsRaw.map((x) => {
    const c = cards.get(x.id) || {};
    return { i: x.id, s: x.slug, t: x.title, f: x.first_line || "", l: c.book_label || "", k: c.book_color || "", a: art.get(x.id) || "",
      p: c.play_embed_url || "", n: x.composers || "", r: x.bible_references || "", h: x.themes || "", b: entries.get(x.id) || [], o: orderKeys(sources.get(x.id) || []).join(",") };
  });
  // "ref" marks a superseded book (not in v_books_home): "Blue Hymn Book 93" still works, but it is not suggested.
  const books = bookRows.map((b) => ({ key: bookName.get(b.id).key, title: b.title, short: b.short_name || b.title, ref: !home.has(b.id) }));
  writeFileSync(join(client, "search-index.json"), JSON.stringify({ books, songs: index }));
}

// The recording each song plays in a playlist (see app/lib/playlistPick.ts).
writeFileSync(join(client, "playlist-picks.json"), JSON.stringify(playlistPicks(read("resources"))));

// Every recording that can play on the site: id → [play address, "source · type", type]. Playlists save only ids and
// look them up here, so a corrected link reaches lists made earlier (app/lib/playlists.ts).
{
  const published = new Set(read("songs").map((x) => x.id));
  writeFileSync(join(client, "recordings.json"), JSON.stringify(Object.fromEntries(read("resources")
    .filter((r) => r.section === "Listen" && r.embed_url && !r.embed_blocked && published.has(r.song_id))
    .map((r) => [r.resource_id, [r.embed_url, `${r.source || "Link"} · ${r.resource_type || "Resource"}`, r.resource_type || "Resource"]]))));
}

// The Bible Companion reading plan: "MM-DD" → its readings, in order (app/lib/readings.ts).
{
  const plan = {};
  for (const r of read("reading_plan")) {
    const day = (plan[`${String(r.month).padStart(2, "0")}-${String(r.day).padStart(2, "0")}`] ??= {});
    if (!day[r.reading_no] || r.label < day[r.reading_no]) day[r.reading_no] = r.label;
  }
  writeFileSync(join(client, "readings.json"), JSON.stringify(Object.fromEntries(Object.entries(plan).map(([d, x]) => [d, Object.keys(x).sort().map((n) => x[n])]))));
}

// Where each song can be heard, for a playlist's columns and for making it on another site (see app/lib/exportData.ts).
writeFileSync(join(client, "playlist-export.json"), JSON.stringify(songLinks(read("resources"), read("songs"), read("song_albums"), PLAYLIST_TYPES, sourceKey)));

// Songs that "Discover another song" on Home draws from: anything playable that is in a book and has a Bible
// reference, the same rule as Song for the day (app/routes/home.tsx). See app/lib/discover.ts.
{
  const cards = new Map(read("cards").map((c) => [c.id, c])), art = new Map(read("art").map((x) => [x.id, x.image_url]));
  const inBook = new Set(read("song_books").map((x) => x.song_id)), still = new Map();
  for (const r of read("resources")) if (r.embed_url && r.image_url) still.set(`${r.song_id} ${r.embed_url}`, r.image_url);
  const list = read("songs").flatMap((x) => {
    const c = cards.get(x.id), refs = String(x.bible_references || "").split(",").map((r) => r.trim()).filter(Boolean);
    if (!c?.play_embed_url || !refs.length || !inBook.has(x.id)) return [];
    return [{ id: x.id, slug: x.slug, title: x.title, firstLine: x.first_line, label: c.book_label, color: c.book_color, image: still.get(`${x.id} ${c.play_embed_url}`) || art.get(x.id) || null, playUrl: c.play_embed_url, composers: x.composers || "", refs: refs.slice(0, 2).join(", ") }];
  });
  writeFileSync(join(client, "discover.json"), JSON.stringify(list));
  console.log(`postbuild: ${list.length} songs to discover`);
}

// Album and composer addresses are "<id>-<name>". If a name is corrected, old links 404; the 404 page
// looks the id up here and moves the visitor to the current address. Old Bubble links use the same list, plus
// books by number and composers by name (app/lib/oldLinks.ts).
const ids = { albums: {}, composers: {}, books: {}, composerNames: {} };
for (const p of pages) {
  const m = p.match(/^\/(albums|composers)\/((\d+)-[^/]*)$/);
  if (m) ids[m[1]][m[3]] = m[2];
}
{
  const home = new Map(read("books_home").map((b) => [b.id, b.key]));
  for (const b of read("books")) { const key = home.get(b.id) || bookKey(b); if (pages.includes(`/books/${key}`)) ids.books[b.id] = key; }
  for (const x of read("people")) if (ids.composers[x.id]) ids.composerNames[x.full_name.trim().toLowerCase()] = ids.composers[x.id];
}
writeFileSync(join(client, "ids.json"), JSON.stringify(ids));

// Old Bubble pages as permanent redirects, in the form Cloudflare Pages reads. GitHub Pages ignores this file;
// there, and inside the app, the not-found page moves the visitor on (app/lib/useOldLinks.ts).
if (!base) writeFileSync(join(client, "_redirects"), Object.entries(OLD_PAGES).filter(([from]) => from !== "/index").map(([from, to]) => `${from} ${to} 301\n${from}/ ${to} 301\n`).join(""));

// Response headers, in the form Cloudflare Pages reads. Its temporary addresses (<project>.pages.dev, and one per
// publish) must stay out of search results; the site's own address doesn't match these rules. Files in assets/ have a
// fingerprint in their names, so a browser can keep them for good.
if (!base) writeFileSync(join(client, "_headers"), `https://:project.pages.dev/*
  X-Robots-Tag: noindex

https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);

// A fingerprint of the words on each page, so that after a deploy only the pages that changed are sent to
// search engines (scripts/indexnow.mjs). Header, footer and code are left out: they change everywhere at once.
{
  const { createHash } = await import("node:crypto");
  const words = (html) => (html.match(/<title>.*?<\/title>/s)?.[0] ?? "") + (html.match(/<main\b.*?<\/main>/s)?.[0] ?? html).replace(/<(script|style)\b.*?<\/\1>/gs, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  const print = (u) => createHash("sha256").update(words(readFileSync(join(client, u, "index.html"), "utf8"))).digest("hex").slice(0, 12);
  writeFileSync(join(client, "page-hashes.json"), JSON.stringify({ run: process.env.GITHUB_RUN_ID || "", hidden: NOINDEX, pages: Object.fromEntries(urls.map((u) => [u, print(u)])) }));
}
console.log(`postbuild: ${urls.length} pages in sitemap (${SITE})${NOINDEX ? ", noindex preview" : ""}`);
