// Uses the built site as a visitor on a phone would, before it is published. Runs in Chrome (GitHub's machines have it).
// The database, players and every other outside address are stood in for, so a fault elsewhere can't stop a publish, and
// nothing is counted or recorded. Songs to try are chosen from the day's own data, so changing the library doesn't break this.
import { chromium } from "playwright-core";
import { BASE, finish, json, ok, serve } from "./build.mjs";

const index = json("search-index.json"), picks = json("playlist-picks.json"), recordings = json("recordings.json"), plan = json("readings.json");
const songById = new Map(index.songs.map((s) => [s.i, s]));
const hostIs = (re) => ([, p]) => re.test(new URL(p[0]).host);
const youtube = Object.entries(picks).filter(hostIs(/youtube/)).map(([id, [url, r]]) => ({ ...songById.get(+id), url, r }));
const [A, B2] = [youtube[0], youtube.find((s) => s.url !== youtube[0].url)]; // two songs that play from YouTube
const quiet = index.songs.find((s) => !picks[s.i] && s.i !== A.i); // one with nothing to play
const numbered = index.songs.map((s) => ({ s, b: s.b[0]?.split(":") })).find((x) => x.b?.[1] && index.books.some((b) => b.key === x.b[0] && !b.short.includes(" ")));

const site = await serve();
const at = (p) => site.url + p;
const browser = await chromium.launch({ channel: "chrome", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const phone = { viewport: { width: 390, height: 844 } };
const LIMIT = 8000; // ms to wait for something to appear
const errors = [], calls = [];
let database = () => null; // what the database answers, by address
let blocked = null; // a file of ours that fails to arrive
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

async function open(options = {}) {
  const c = await browser.newContext({ ...phone, ...options });
  c.setDefaultTimeout(LIMIT);
  const outside = (u) => !u.href.startsWith(site.url);
  await c.route((u) => outside(u) || (blocked && u.href.includes(blocked)), (r) => {
    const q = r.request(), u = q.url();
    if (!outside(new URL(u))) return r.fulfill({ status: 503, body: "" });
    if (q.resourceType() === "document") return r.fulfill({ contentType: "text/html", body: "<script>window.log=[];addEventListener('message',e=>log.push(String(e.data)))</script>player" });
    if (/supabase\.co/.test(u) && q.resourceType() === "fetch") {
      calls.push(u);
      const a = database(u, q);
      return r.fulfill({ headers: cors, status: a?.status ?? 200, contentType: "application/json", body: JSON.stringify(a?.status ? {} : a ?? []) });
    }
    return r.fulfill({ status: 204, headers: cors, body: "" });
  });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  return p;
}
/** Runs one group of checks. A page error during it, or a step that can't be done, is a failure. */
async function check(name, fn) {
  errors.length = 0; calls.length = 0; database = () => null; blocked = null;
  try { await fn(); } catch (e) { ok(`${name} (stopped)`, false, String(e.message).split("\n").slice(0, 3).join(" ")); }
  ok(`${name}: no page errors`, !errors.length, errors.slice(0, 3));
}
/** Waits until `fn` (in the page) is true. */
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: LIMIT }).then(() => true, () => false);
const appears = (p, text) => until(p, (t) => document.querySelector("main").innerText.includes(t), text);
const running = (p) => p.waitForFunction(() => window.CMPlayer, null, { timeout: LIMIT });
const save = (p, key, value) => p.evaluate(([k, v]) => { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }, [key, typeof value === "string" || value === null ? value : JSON.stringify(value)]);
/** Opens a playlist, unless the browser's history already has it open. */
const openList = async (p, name) => { await p.locator(".plrow", { hasText: name }).waitFor(); if (!(await p.locator(".plopen").count())) await p.locator(".plrow button", { hasText: name }).first().click(); await p.locator(".plopen").waitFor(); };
const saved = (p, key) => p.evaluate((k) => localStorage.getItem(k), key);

const p = await open({ serviceWorkers: "block" });

await check("Main pages", async () => {
  for (const u of ["", "songs/", "search/", "bible/", "playlists/", "albums/", "composers/", "about/", "privacy/", `song/${A.s}/`, `books/${index.books[0].key}/`]) {
    await p.goto(at(u));
    await running(p);
    ok(`/${u} has a heading`, (await p.locator("main h1").first().innerText()).trim().length > 0);
    ok(`/${u} fits a phone`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  const asked = calls.filter((u) => !u.includes("cm-bible")); // a song page fetches its Bible text
  ok("those pages ask the database for nothing", !asked.length, asked.slice(0, 5));
});

await check("Home", async () => {
  await p.goto(at(""));
  ok("the song for the day appears", await until(p, () => document.querySelector(".sod a[href*='/song/']")));
  ok("the site's own fonts are used", await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some((f) => /Cormorant/.test(f.family) && f.status === "loaded") && [...document.fonts].some((f) => /Inter/.test(f.family) && f.status === "loaded"); }));
});

await check("Home shelf", async () => {
  for (const width of [320, 412, 768, 1200]) {
    await p.setViewportSize({ width, height: 844 });
    await p.goto(at(""));
    // A long title and larger text than usual: each count must stay inside its spine, clear of the title.
    const bad = await p.evaluate(async () => {
      await document.fonts.ready;
      document.querySelector(".bookspine-t").textContent = "A Much Longer Worship Book";
      for (const el of document.querySelectorAll(".bookspine-t, .bookspine-n")) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * 1.3}px`;
      return [...document.querySelectorAll(".bookspine")].filter((a) => {
        const s = a.getBoundingClientRect(), t = a.querySelector(".bookspine-t").getBoundingClientRect(), n = a.querySelector(".bookspine-n").getBoundingClientRect();
        return s.bottom - n.bottom < 13 || n.top - t.bottom < 4;
      }).map((a) => a.textContent);
    });
    ok(`the song counts sit inside their books at ${width} px`, !bad.length, bad);
  }
  await p.setViewportSize(phone.viewport);
});

await check("Search", async () => {
  database = () => [];
  await p.goto(at("search/"));
  await running(p);
  const box = p.locator("main input[type=search], main input.wide").first();
  const book = index.books.find((b) => b.key === numbered.b[0]);
  await box.fill(`${book.short} ${numbered.b[1]}`);
  ok("a book and number finds the song", await until(p, (h) => document.querySelector(`main a[href$="${h}"]`), `/song/${numbered.s.s}/`));
  await p.waitForTimeout(700);
  ok("without asking the database", !calls.some((u) => /search_songs/.test(u)), calls);
  await box.fill("graec"); // a spelling mistake: only the database can help
  for (let i = 0; i < 40 && !calls.some((u) => /search_songs/.test(u)); i++) await p.waitForTimeout(100);
  ok("a spelling mistake is sent to the database", calls.some((u) => /search_songs/.test(u)));
});

await check("Daily readings", async () => {
  await p.goto(at("bible/"));
  await p.locator(".readings input[type=date]").fill("2027-03-14");
  ok("the day's three readings are shown", await until(p, (want) => want.every((l) => document.querySelector(".readings").innerText.includes(l)), plan["03-14"]));
  const counted = p.locator(".reading-btn").first();
  const count = Number((await counted.innerText()).match(/(\d+) songs?/)?.[1]);
  await counted.click();
  ok("a reading lists as many songs as it says", count > 0 && (await p.locator(".reading .songlist > li").count()) === count, count);
  await p.locator(".readings input[type=date]").fill("2028-02-29");
  ok("29 February repeats the 28th", await until(p, (want) => want.every((l) => document.querySelector(".readings").innerText.includes(l)), plan["02-28"]));
});

// Every form a playlist has ever been saved in must still open, and the original must stay where it was.
const OLD = [
  ["the Bubble site's bare song numbers", [A.i, B2.i]],
  ["song numbers saved as text", [String(A.i), String(B2.i)]],
  ["the Bubble site's songs", [{ s: String(A.i) }, { s: String(B2.i), r: String(B2.r) }]],
  ["songs with copied details", [{ s: A.i, g: A.s, ti: A.t, pu: A.url }, { s: B2.i, r: B2.r, u: B2.url, d: "YouTube · Official Recording", t: "Official Recording", g: B2.s, ti: B2.t }]],
];
await p.goto(at("playlists/"));
for (const [what, items] of OLD) await check(`Playlists from ${what}`, async () => {
  const before = JSON.stringify([{ id: "x1", n: "Sunday", s: items }]);
  await save(p, "pl_lists_v2", null); await save(p, "pl_lists_v1", before);
  await p.goto(at("playlists/"));
  await openList(p, "Sunday");
  ok("both songs are listed", await until(p, (t) => t.every((x) => document.querySelector(".plopen")?.innerText.includes(x)), [A.t, B2.t]));
  ok("both can be played", await until(p, () => document.querySelectorAll(".plplay[aria-label]").length === 2));
  ok("the original is left as it was", (await saved(p, "pl_lists_v1")) === before);
  const now = JSON.parse(await saved(p, "pl_lists_v2")), l = now.lists?.[0];
  ok("saved in the new form", now.v === 2 && l?.id === "x1" && l.name === "Sunday" && l.created_at && l.items.map((x) => x.song_id).join() === `${A.i},${B2.i}` && l.items.every((x) => Object.keys(x).sort().join() === "resource_id,song_id"), now);
});

await check("Playlists", async () => {
  await p.reload();
  await openList(p, "Sunday");
  await p.click(".pl-edit");
  await p.click(`[aria-label="Move ${B2.t.replace(/"/g, '\\"')} up"]`);
  ok("a song can be moved", await until(p, (id) => JSON.parse(localStorage.getItem("pl_lists_v2")).lists[0].items[0].song_id === id, B2.i));
  p.once("dialog", (d) => d.accept());
  await p.click(".plopen >> text=Delete");
  await p.reload();
  ok("a deleted playlist doesn't come back from the old copy", await appears(p, "No playlists yet"));

  await p.goto(at(`song/${A.s}/`));
  await running(p);
  await p.locator('.song-head button[aria-label$="to a playlist"]').click();
  await p.fill('[role=dialog] input[aria-label="New playlist name"]', "Evening");
  await p.click("[role=dialog] >> text=Create and add");
  ok("a song page can start a playlist", await until(p, () => /Added to/.test(document.querySelector("[role=dialog]").innerText)));
  await p.click("[role=dialog] >> text=Open Playlists");
  ok("and it is on the Playlists page", await appears(p, "Evening"));

  await save(p, "pl_lists_v2", { v: 2, lists: [{ id: "m", name: "Gone", created_at: "2027-01-01T00:00:00Z", updated_at: "2027-01-01T00:00:00Z", items: [{ song_id: 99999999, resource_id: null }, { song_id: A.i, resource_id: 99999999 }] }] });
  await p.goto(at("playlists/"));
  await openList(p, "Gone");
  ok("a song that has gone is explained", await appears(p, "no longer in the library"));
  ok("a recording that has gone is explained", await appears(p, "recording is no longer available"));

  blocked = "search-index";
  await p.reload();
  ok("a failed look-up says the playlist is safe", await appears(p, "Your playlist is safe"));
  blocked = null;
  await p.click("text=Try again");
  ok("Try again works", await appears(p, A.t));

  for (const bad of ["null", "{bad", '{"v":2}', '{"v":2,"lists":[null,{"id":"a","items":{}}]}']) {
    await save(p, "pl_lists_v2", bad); await save(p, "pl_lists_v1", "{bad");
    await p.goto(at("playlists/"));
    await running(p);
    ok(`damaged playlists don't break the page: ${bad}`, (await p.locator("h1").first().innerText()) === "Playlists");
  }
  ok("playlists ask the database for nothing", !calls.some((u) => /search_songs/.test(u)), calls);
});

await check("Playing", async () => {
  const player = () => p.evaluate(() => ({ url: window.CMPlayer.url, playing: window.CMPlayer.playing, title: document.querySelector(".cmp-title")?.textContent }));
  const says = async (d) => { const f = p.frames().find((x) => /youtube/.test(x.url())); await f.evaluate((m) => parent.postMessage(JSON.stringify(m), "*"), d); };
  await save(p, "pl_lists_v2", { v: 2, lists: [{ id: "p", name: "Both", created_at: "", updated_at: "", items: [A, quiet, B2].filter(Boolean).map((s) => ({ song_id: s.i, resource_id: null })) }] });
  await p.goto(at("playlists/"));
  await p.click('[aria-label="Play Both"]');
  ok("a playlist starts", await until(p, (t) => document.querySelector(".cmp-title")?.textContent === t, A.t), await player());
  await until(p, () => document.querySelector("iframe[src*=youtube]"));
  await p.waitForTimeout(500);
  await says({ event: "onStateChange", info: 1 }); await says({ event: "onStateChange", info: 0 });
  ok("and carries on to the next song it can play", await until(p, (t) => document.querySelector(".cmp-title")?.textContent === t, B2.t), await player());

  await p.goto(at("playlists/"));
  await p.click('[aria-label="Play Both"]');
  await until(p, () => document.querySelector("iframe[src*=youtube]"));
  await p.waitForTimeout(500);
  await says({ event: "onError", info: 150 });
  ok("a video its owner blocks is explained", await until(p, () => /doesn.t allow/.test(document.querySelector(".cmp-blocked")?.innerText)));
  ok("and the playlist carries on", await until(p, (t) => document.querySelector(".cmp-title")?.textContent === t, B2.t), await player());

  await p.goto(at(`song/${A.s}/`));
  await running(p);
  await p.click(".song-head .btn.primary");
  ok("Play on a song page starts it", await until(p, (t) => document.querySelector(".cmp-title")?.textContent === t, A.t), await player());
  await p.click('.tabbar a[href$="/songs/"]');
  ok("it stays open on the next page", await until(p, () => location.pathname.endsWith("/songs/") && !!document.querySelector(".cmp-title")));
});

await check("Bible text", async () => {
  const withText = index.songs.find((s) => /^[A-Z][a-z]+ \d+(:|,|$)/.test(s.r));
  const text = { ok: true, ref: "Psalm 5", version: "KJV", link: "https://x", verses: [{ n: 1, t: "Give ear" }] };
  const outage = { ok: false, ref: "Psalm 5", version: "KJV", link: "https://x", reason: "upstream_error" };
  const asked = () => calls.filter((u) => u.includes("cm-bible")).length;
  const show = async () => {
    calls.length = 0;
    await p.goto(at(`song/${withText.s}/`));
    await running(p);
    await p.locator(".bible").scrollIntoViewIfNeeded();
  };

  let failing = 1; // how many more requests fail
  database = (u) => (u.includes("cm-bible") ? (failing-- > 0 ? outage : text) : null);
  await show();
  ok("one failure is retried without a tap", await appears(p, "Give ear"));
  ok("with one more request", asked() === 2, asked());
  ok("and no error is shown", !(await p.locator(".bible").innerText()).includes("isn't available"));

  failing = 2;
  await show();
  ok("an outage is explained", await appears(p, "isn't available right now"));
  ok("after the one retry", asked() === 2, asked());
  await p.waitForTimeout(2000);
  ok("and it stops asking", asked() === 2, asked());
  await p.click(".passage >> text=Try again");
  ok("Try again works", await appears(p, "Give ear"));
});
await p.context().close();

await check("Offline", async () => {
  const q = await open();
  await q.goto(at(""));
  await q.evaluate(() => navigator.serviceWorker.ready);
  // The main pages are saved a moment after the first visit.
  const last = JSON.stringify(index.books.map((b) => `${BASE}books/${b.key}/`));
  await q.waitForFunction(async (want) => { for (const u of JSON.parse(want)) if (!(await caches.match(u))) return false; return !!(await caches.match(document.baseURI)); }, last, { timeout: 60_000, polling: 500 });
  await q.context().setOffline(true);
  for (const [u, t] of [["", ""], ["songs/", "All songs"], ["bible/", "Songs by"], ["playlists/", "Playlists"], [`books/${index.books[0].key}/`, ""]]) {
    await q.goto(at(u));
    const h = await q.locator("main h1").first().innerText();
    ok(`/${u} opens`, h.startsWith(t) && !/offline/i.test(h), h);
  }
  await q.goto(at("bible/"));
  ok("today's readings work", await until(q, () => document.querySelectorAll(".readings ul.plain > li").length === 3));
  await q.context().close();
});

await browser.close();
site.close();
finish("Browser checks");
