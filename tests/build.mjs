// Shared by the checks: the built site, its data, and a small server that answers like Cloudflare Pages does.
import http from "node:http";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";

export const ROOT = "build/client";
export const BASE = `/${(process.env.BASE_PATH || "/").replace(/^\/|\/$/g, "")}/`.replace("//", "/");
export const json = (name) => JSON.parse(readFileSync(join(ROOT, name), "utf8"));
export const cache = (name) => JSON.parse(readFileSync(`data/cache/${name}.json`, "utf8"));

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".data": "text/x-script", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain" };

/** What the site answers for an address: a file, a forward to the address ending in "/", or the not-found page. */
export function answer(pathname) {
  let p = decodeURIComponent(pathname);
  if (!p.startsWith(BASE)) return { status: 404, body: "", type: "text/plain" };
  let f = join(ROOT, p.slice(BASE.length));
  if (existsSync(f) && statSync(f).isDirectory()) {
    if (!p.endsWith("/")) return { status: 308, location: `${p}/` };
    f = join(f, "index.html");
  }
  if (!existsSync(f)) return { status: 404, body: readFileSync(join(ROOT, "404.html")), type: TYPES[".html"] };
  return { status: 200, body: readFileSync(f), type: TYPES[extname(f)] || "application/octet-stream" };
}

export function serve() {
  return new Promise((done) => {
    const s = http.createServer((q, r) => {
      const u = new URL(q.url, "http://x"), a = answer(u.pathname);
      r.writeHead(a.status, a.location ? { location: a.location + u.search } : { "content-type": a.type });
      r.end(a.body);
    }).listen(0, "127.0.0.1", () => done({ url: `http://localhost:${s.address().port}${BASE}`, close: () => s.close() }));
  });
}

/** Every page, as addresses within the site ("song/blue-32-one/"). */
export function pages() {
  const out = [];
  (function walk(dir, at) {
    for (const name of readdirSync(dir)) {
      if (at === "" && name === "assets") continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p, `${at}${name}/`);
      else if (name === "index.html") out.push(at);
    }
  })(ROOT, "");
  return out;
}

let passed = 0;
const failures = [];
export function ok(name, good, detail) {
  if (good) { passed++; return; }
  failures.push(name);
  const line = `${name}${detail === undefined ? "" : `: ${JSON.stringify(detail).slice(0, 600)}`}`;
  console.log(process.env.GITHUB_ACTIONS ? `::error::Check failed: ${line}` : `FAIL  ${line}`);
}
export function finish(what) {
  console.log(`${what}: ${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
}
