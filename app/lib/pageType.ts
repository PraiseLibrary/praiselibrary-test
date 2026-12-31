// What kind of page an address is, for Analytics and the health reports.
const KINDS: Record<string, string> = { song: "song", books: "book", bible: "bible_chapter", albums: "album", composers: "composer" };
const TOP: Record<string, string> = { "/": "home", "/songs": "all_songs", "/search": "search", "/bible": "by_bible", "/playlists": "playlists", "/about": "about", "/privacy": "privacy", "/donate": "donate", "/albums": "albums", "/composers": "composers" };

/** The address within the site, without the folder a test copy is in or the last "/". */
export function sitePath(pathname: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return (base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname).replace(/\/$/, "") || "/";
}
/** For a page about one thing: its kind and its key ("song", "blue-32-one"). */
export function pageKey(pathname: string): [string, string] | null {
  const m = sitePath(pathname).match(/^\/(song|books|bible|albums|composers)\/([^/]+)/);
  return m && [KINDS[m[1]], m[2]];
}
export const pageType = (pathname: string) => pageKey(pathname)?.[0] || TOP[sitePath(pathname)] || "other";
