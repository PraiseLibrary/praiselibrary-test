// Publishes a finished build to Cloudflare Pages and checks it there. Run by .github/workflows/deploy-pages.yml:
//   node scripts/cloudflare.mjs <folder>
// Needs two GitHub secrets (Settings → Secrets and variables → Actions), entered by Josh and never written down here:
//   CLOUDFLARE_API_TOKEN    a token that can only edit Cloudflare Pages
//   CLOUDFLARE_ACCOUNT_ID
// The first run creates the Pages project. The site's own address is added in Cloudflare by hand on launch day; until
// then the site is only at <project>.pages.dev, where search engines are told to keep out (_headers) and nothing is counted.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const WRANGLER = "wrangler@4.177.0"; // Cloudflare's own tool, fixed so an update can't change a publish by surprise
const BRANCH = "main"; // what Cloudflare calls the live version
const PROJECT = process.env.PROJECT || "praise-library";
const RUN = process.env.GITHUB_RUN_ID || "";
const clean = (name) => (process.env[name] || "").replace(/\s+/g, ""); // a pasted value can carry a line break
const TOKEN = clean("CLOUDFLARE_API_TOKEN"), ACCOUNT = clean("CLOUDFLARE_ACCOUNT_ID");

const HINT = 'Check the two secrets: the token needs "Cloudflare Pages: Edit", and the account ID must be from the same account.';

async function api(path, init = {}) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pages/projects${path}`, {
    ...init, headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30000),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, result: body.result, error: (body.errors || []).map((e) => `${e.message} (${e.code})`).join("; ") || `HTTP ${res.status}` };
}

/** The Pages project, created if this is the first publish. */
async function project() {
  const found = await api(`/${PROJECT}`);
  if (found.result) return found.result;
  if (found.status !== 404) throw new Error(`Cloudflare refused the request: ${found.error}. ${HINT}`);
  console.log(`Creating the Pages project "${PROJECT}"`);
  const made = await api("", { method: "POST", body: JSON.stringify({ name: PROJECT, production_branch: BRANCH }) });
  if (!made.result) throw new Error(`The Pages project could not be created: ${made.error}. ${HINT}`);
  return made.result;
}

/** Looks at the published site the way a visitor would. Returns what is wrong, if anything. */
async function check(address, folder) {
  const get = (path) => fetch(address + path, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(20000) });
  let run = null;
  for (let i = 0; i < 24 && run !== RUN; i++) {
    if (i) await new Promise((r) => setTimeout(r, 5000));
    run = await get(`/page-hashes.json?t=${Date.now()}`).then((r) => r.json()).then((j) => j.run, () => null);
  }
  if (run !== RUN) return ["the new version isn't showing after two minutes"];
  const wrong = [];
  const pages = readFileSync(join(folder, "sitemap.xml"), "utf8").match(/<loc>.*?<\/loc>/g).map((l) => l.slice(5, -6));
  const song = pages.find((u) => u.includes("/song/"));
  const home = await get("/");
  if (home.status !== 200) wrong.push(`Home answered ${home.status}`);
  if (!/noindex/.test(home.headers.get("x-robots-tag") || "")) wrong.push("the temporary address isn't hidden from search engines");
  const page = await get(new URL(song).pathname);
  if (page.status !== 200 || !(await page.text()).includes(`href="${song}"`)) wrong.push(`the song page ${song} answered ${page.status} or has the wrong address in it`);
  const missing = await get("/no-such-page/");
  if (missing.status !== 404) wrong.push(`a page that doesn't exist answered ${missing.status}, not 404`);
  const old = await get("/browse");
  if (old.status !== 301 || !(old.headers.get("location") || "").endsWith("/songs/")) wrong.push(`the old page /browse answered ${old.status}, not a redirect to /songs/`);
  return wrong;
}

const folder = process.argv[2];
if (!folder || !TOKEN || !ACCOUNT) throw new Error("Needs a folder and the two Cloudflare secrets");
const { subdomain, domains = [] } = await project();
const sent = spawnSync("npx", ["--yes", WRANGLER, "pages", "deploy", folder, "--project-name", PROJECT, "--branch", BRANCH, "--commit-message", `GitHub run ${RUN}`, "--commit-dirty=true"], {
  stdio: "inherit", env: { ...process.env, CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_ACCOUNT_ID: ACCOUNT, WRANGLER_SEND_METRICS: "false", CI: "1" },
});
if (sent.status !== 0) throw new Error("Cloudflare did not accept the files; its reason is above");
const address = `https://${subdomain}`;
const wrong = await check(address, folder);
const report = [`Cloudflare Pages: ${address}`, `Addresses: ${domains.join(", ") || subdomain}`, wrong.length ? `Problems: ${wrong.join("; ")}` : "Checks passed: Home, a song, a missing page, an old Bubble page, hidden from search engines"];
console.log(report.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.map((l) => `- ${l}\n`).join(""));
if (wrong.length) process.exitCode = 1;
