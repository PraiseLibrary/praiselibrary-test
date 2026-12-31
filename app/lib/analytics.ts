// Google Tag Manager plus one "page_view" event per page, with what kind of page it is.
// Loads only at the site's own address (never on the test copy or a temporary address), and only when GTM_ID is set.
// In GTM, a GA4 Event tag on the custom event "pl_page_view" can send page_type, song_id, book and bible_book
// as event parameters, so reports can be split by song, book or Bible book rather than just by address.
import { useEffect } from "react";
import { useLocation } from "react-router";
import { GTM_ID } from "../config";
import { isOldLink } from "./oldLinks";
import { pageKey, pageType } from "./pageType";
import { counting } from "../site";

declare global { interface Window { dataLayer?: Record<string, unknown>[] } }

export const analyticsOn = () => !!GTM_ID && counting();

let loaded = false;
function load() {
  if (loaded || !analyticsOn()) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(s);
}

/** Send any named event (play, add_to_playlist, search, filter...) with parameters. */
export function track(event: string, params: Record<string, unknown> = {}) {
  if (!analyticsOn()) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
}

function pageInfo(path: string): Record<string, string> {
  const found = pageKey(path);
  if (!found) return { page_type: pageType(path) };
  const [kind, key] = found;
  return { page_type: kind, page_key: key, ...(kind === "song" ? { song_slug: key } : kind === "book" ? { book: key } : {}) };
}

/** Call once in the app shell. Fires after each navigation, once the new page's title is set. */
export function usePageViews() {
  const loc = useLocation();
  // The search pop-up adds ?search=1 to the address; opening or closing it is not a new page.
  const q = new URLSearchParams(loc.search);
  q.delete("search");
  const query = q.toString() ? `?${q}` : "";
  useEffect(() => {
    // An old Bubble link is about to move on (useOldLinks), so count only the page it opens.
    if (!analyticsOn() || isOldLink(loc.pathname, loc.search)) return;
    load();
    const t = setTimeout(() => {
      track("pl_page_view", {
        page_path: loc.pathname, page_search: query, page_title: document.title,
        ...pageInfo(loc.pathname),
        song_id: document.querySelector<HTMLElement>("[data-song-id]")?.dataset.songId,
      });
    }, 60);
    return () => clearTimeout(t);
  }, [loc.pathname, query]);
}
