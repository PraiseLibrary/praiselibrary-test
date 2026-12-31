// Health reports, for the maintenance dashboard: how long pages take to appear, and errors visitors run into.
// Sent to the Edge Function cm-perf (stored in cm_admin.perf_visits and perf_errors). Nothing here says who the visitor is:
// no id, no cookie, and never what they typed (an address's ?query is left out).
import { SUPABASE_URL } from "../config";
import { SITE_URL } from "../site";
import { pageType } from "./pageType";

const TEST_COPY = "praiselibrary.github.io"; // cm-perf keeps its reports apart, marked "test"
const MAX_ERRORS = 5; // a page visit; one fault can repeat endlessly
const SEND_AFTER = 10_000;
let ready = false;
const sent = new Set<string>();

const on = () => typeof window !== "undefined" && [new URL(SITE_URL).host, TEST_COPY].includes(location.host) && !/bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent);
const phone = () => matchMedia("(max-width: 767px)").matches;
function send(report: Record<string, unknown>) {
  try { navigator.sendBeacon?.(`${SUPABASE_URL}/functions/v1/cm-perf`, JSON.stringify(report)); } catch { /* never let this break a page */ }
}

/** Report something that went wrong. "request": our database or the Bible text didn't answer properly. */
export function reportProblem(kind: "page" | "request", message: string) {
  if (!on()) return;
  // Without a signal, failed requests are expected and the page says so.
  if (kind === "request" && !navigator.onLine) return;
  const msg = message.replace(/\?[^\s)"']*/g, "").replace(/\s+/g, " ").trim().slice(0, 200) || "unknown";
  if (sent.has(msg) || sent.size >= MAX_ERRORS) return;
  sent.add(msg);
  send({ k: "error", kind, msg, v: pageType(location.pathname), path: location.pathname, mob: phone() });
}

const IGNORE = /ResizeObserver loop|^Script error\.?$/;
const HARMLESS = new Set(["AbortError", "NotAllowedError"]); // a request given up on purpose; a phone refusing to start sound by itself

/** Call once, when the app starts. */
export function initHealth() {
  if (ready || !on()) return;
  ready = true;
  window.addEventListener("error", (e) => {
    // Browser extensions run in the page too; only this site's own code counts.
    if (!e.message || IGNORE.test(e.message) || (e.filename && !e.filename.startsWith(location.origin))) return;
    reportProblem("page", e.message);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { name?: string; message?: string } | undefined;
    if (r?.name && HARMLESS.has(r.name)) return;
    reportProblem("page", String(r?.message || r || "unhandled rejection"));
  });

  // Load time of the first page. A tab opened in the background is drawn late on purpose, so it isn't measured.
  if (document.visibilityState !== "visible") return;
  let shown = 0;
  try { new PerformanceObserver((l) => { for (const x of l.getEntries()) shown = x.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch { /* not in this browser */ }
  let done = false;
  const type = pageType(location.pathname);
  const report = () => {
    if (done) return;
    done = true;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const main = shown || performance.getEntriesByName("first-contentful-paint")[0]?.startTime || nav?.loadEventEnd;
    if (!nav || !main) return;
    const calls = performance.getEntriesByType("resource").filter((x) => x.name.startsWith(SUPABASE_URL) && /\/(rest|functions)\/v1\//.test(x.name) && !x.name.includes("cm-perf"));
    send({
      app: "react", v: type, s: Math.round(main), t: Math.round(nav.responseStart), d: Math.round(nav.domContentLoadedEventEnd),
      c: calls.length, m: Math.round(Math.max(0, ...calls.map((x) => x.duration))), mob: phone(),
      n: (navigator as { connection?: { effectiveType?: string } }).connection?.effectiveType || "",
    });
  };
  setTimeout(report, SEND_AFTER);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") report(); });
}
