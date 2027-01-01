// Checks on every built page, before it is published. No browser needed.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { aboutText } from "../app/lib/aboutText.server.ts";
import { songsForReading } from "../app/lib/readingSongs.ts";
import { BASE, ROOT, answer, cache, finish, json, ok, pages } from "./build.mjs";

const all = pages(), known = new Set(all);
const songs = cache("songs"), index = json("search-index.json");

// The data arrived whole. (An empty or cut-off download would otherwise publish a site with songs missing.)
ok("there are songs", songs.length > 0);
ok("every song has a page", songs.every((s) => known.has(`song/${s.slug}/`)), songs.filter((s) => !known.has(`song/${s.slug}/`)).slice(0, 5).map((s) => s.slug));
ok("every song can be searched", index.songs.length === songs.length, [index.songs.length, songs.length]);
ok("song addresses are all different", new Set(songs.map((s) => s.slug)).size === songs.length);
for (const b of cache("books_home")) ok(`the ${b.key} book has a page`, known.has(`books/${b.key}/`));
for (const p of ["", "songs/", "search/", "bible/", "playlists/", "albums/", "composers/", "about/", "privacy/"]) ok(`page /${p}`, known.has(p));

// The site itself is built without NOINDEX; the test copy and previews are built with it.
const live = process.env.NOINDEX !== "1";
const wrong = { heading: [], words: [], links: [], outside: [], editing: [] };
const checked = new Map();
for (const p of all) {
  const html = readFileSync(join(ROOT, p, "index.html"), "utf8");
  const main = (html.match(/<main\b[\s\S]*?<\/main>/)?.[0] ?? "").replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
  if (!/<h1[^>]*>\s*[^<\s]/.test(main)) wrong.heading.push(p);
  const text = main.replace(/<[^>]*>/g, " ");
  if (/\bundefined\b|\[object Object\]|\bNaN\b/.test(text)) wrong.words.push(p);
  // Nothing a page needs before it can appear may come from someone else's server.
  const head = html.slice(0, html.indexOf("</head>"));
  if (/<link[^>]+rel="stylesheet"[^>]+href="https?:|<script[^>]+src="https?:/.test(head)) wrong.outside.push(p);
  if (live && /github\.com\/[^"]+\/edit\/[^"]*\/content\//.test(html)) wrong.editing.push(p);
  for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="(\/[^"#?]*)/g)) {
    if (!checked.has(href)) checked.set(href, answer(href).status);
    if (checked.get(href) === 404) wrong.links.push(`${href} on /${p}`);
  }
}
ok("every page has a heading", !wrong.heading.length, wrong.heading.slice(0, 5));
ok("no page shows a programming word", !wrong.words.length, wrong.words.slice(0, 5));
ok("no links to missing pages", !wrong.links.length, wrong.links.slice(0, 8));
ok("no page waits for another company's server", !wrong.outside.length, wrong.outside.slice(0, 5));
// "Edit ... text" links are for the test copy only (app/components/EditText.tsx).
ok("the site itself has no edit-text links", !wrong.editing.length, wrong.editing.slice(0, 5));
if (live) ok("every line of content/about.txt is understood", !aboutText().problems.length, aboutText().problems.slice(0, 5));

// The Home shelf stands the books oldest first.
const published = new Map(cache("books").map((b) => [b.id, b.publish_date ?? Infinity]));
const yearOf = new Map(cache("books_home").map((b) => [b.key, published.get(b.id)]));
const spines = [...readFileSync(join(ROOT, "index.html"), "utf8").matchAll(/aria-controls="preview-([^"]+)"/g)].map((m) => m[1]);
ok("the books on the shelf are in order of publishing year", spines.length > 0 && spines.every((k, i) => i === 0 || yearOf.get(spines[i - 1]) <= yearOf.get(k)), spines);

// Daily readings: three a day, and each one's songs can be worked out.
const plan = json("readings.json");
ok("readings for all 365 days", Object.keys(plan).length === 365 && Object.values(plan).every((x) => x.length === 3), Object.keys(plan).length);
const labels = [...new Set(Object.values(plan).flat())];
const books = new Set(index.songs.flatMap((s) => s.r.split(",").map((r) => r.trim().replace(/ \d.*$/, "")).filter(Boolean)));
const chapters = new Set(index.songs.flatMap((s) => s.r.split(",").map((r) => r.trim().replace(/:.*$/, "")).filter(Boolean)));
const expected = labels.filter((l) => { const m = l.replace(/^Psalms/, "Psalm").match(/^(.+?) (\d+)–(\d+)$/); return m && books.has(m[1]) && Array.from({ length: m[3] - m[2] + 1 }, (_, i) => `${m[1]} ${+m[2] + i}`).some((c) => chapters.has(c)); });
ok("a range of chapters finds the songs of each chapter", expected.every((l) => songsForReading(index, l).length > 0), expected.filter((l) => !songsForReading(index, l).length).slice(0, 5));

// Playlists look their recordings up here.
const recordings = json("recordings.json"), picks = json("playlist-picks.json");
ok("every recording a playlist would choose can be looked up", Object.values(picks).every(([url, id]) => recordings[id]?.[0] === url));

// The offline list, and the files it promises.
const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
ok("the offline worker was filled in", !/__BUILD__|"__PAGES__"/.test(sw));
const saved = JSON.parse(sw.match(/const PAGE_FILES = (\[.*?\]);/)?.[1] ?? "[]");
for (const b of cache("books_home")) ok(`the ${b.key} book is saved for offline use`, saved.includes(`books/${b.key}/`));
ok("everything saved for offline use exists", saved.every((f) => answer(BASE + f).status === 200), saved.filter((f) => answer(BASE + f).status !== 200));
for (const f of ["search-index.json", "playlist-picks.json", "playlist-export.json", "recordings.json", "readings.json", "discover.json", "song-ids.json", "ids.json", "404.html", "sitemap.xml"]) ok(`file ${f}`, existsSync(join(ROOT, f)));

console.log(`${all.length} pages, ${checked.size} different links`);
finish("Page checks");
