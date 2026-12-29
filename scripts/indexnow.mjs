// Tells Bing and the other IndexNow search engines (Yandex, Seznam, Naver, but not Google) which pages changed.
// Run by .github/workflows/deploy-pages.yml around each deploy:
//   node scripts/indexnow.mjs before   saves the page list of the version that is live now
//   node scripts/indexnow.mjs after    waits for the new version, compares the two and sends the differences
// ALL=1 sends every page (launch day). Nothing is sent while SITE shows another website (praiselibrary.com before
// launch) or forwards to another address (songs.praiselibrary.com after it).
// SITE = where this copy is served. The list (page-hashes.json, written by postbuild) holds a fingerprint of the
// words on each page. A hidden copy only reports what it would have sent.
// The key only proves that we control the address, so it is public by design: public/<key>.txt.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const SITE = (process.env.SITE || "").replace(/\/$/, "");
const RUN = process.env.GITHUB_RUN_ID || "";
const SAVED = "live-pages.json";
const KEY = readdirSync("public").find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, -4);

/** The page list of whatever is live, or null if there isn't one yet. */
async function livePages() {
  try {
    const res = await fetch(`${SITE}/page-hashes.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/** Whether SITE itself serves this website: its key file answers there, without being forwarded. */
async function served() {
  try {
    const res = await fetch(`${SITE}/${KEY}.txt`, { redirect: "manual", signal: AbortSignal.timeout(15000), cache: "no-store" });
    return res.ok && (await res.text()).trim() === KEY;
  } catch { return false; }
}

/** Addresses that are new, changed or gone. With no earlier list, every page counts as new. */
export function changed(before, after) {
  const a = before?.pages || {}, b = after.pages;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((p) => a[p] !== b[p]);
}

async function main(step) {
  if (!SITE || !KEY) throw new Error("SITE or the key file is missing");
  if (step === "before") {
    const pages = await livePages();
    if (pages) writeFileSync(SAVED, JSON.stringify(pages));
    console.log(pages ? `Live now: ${Object.keys(pages.pages).length} pages` : "The live version has no page list yet");
    return;
  }
  if (!(await served())) { console.log(`${SITE} doesn't serve this website, so nothing was sent`); return; }
  let now = null;
  for (let i = 0; i < 20 && now?.run !== RUN; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10000));
    now = await livePages();
  }
  if (now?.run !== RUN) throw new Error("The new version isn't showing yet, so nothing was sent. Search engines will still find these pages through the sitemap.");
  const list = changed(existsSync(SAVED) && process.env.ALL !== "1" ? JSON.parse(readFileSync(SAVED, "utf8")) : null, now);
  console.log(`${list.length} of ${Object.keys(now.pages).length} pages changed`);
  if (now.hidden) { console.log("Hidden copy: nothing sent"); return; }
  if (!list.length) return;
  const { host } = new URL(SITE);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: list.slice(0, 10000).map((p) => SITE + p) }),
    signal: AbortSignal.timeout(30000),
  });
  console.log(`IndexNow answered ${res.status} (200 or 202 means accepted)`);
  if (!res.ok) throw new Error((await res.text()).slice(0, 300) || `IndexNow answered ${res.status}`);
}

if (process.argv[1]?.endsWith("indexnow.mjs")) await main(process.argv[2]);
