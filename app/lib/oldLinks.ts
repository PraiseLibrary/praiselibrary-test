// Links from the old Bubble site. It was one page whose address said what to show:
//   ?view=detail&song=166            a song (also ?song=166 on its own)
//   ?view=book&coll=4 or coll=green  a book, by number or name        ?view=album&coll=3   an album
//   ?view=browse&books=Green&themes=…&types=…&ref=Psalm 23&composer=…&sort=new        All songs, filtered
//   ?view=bible&book=Psalm           By Bible                         ?view=library        playlists
//   ?view=playing, ?view=home        Home (?search=1 opens the search box, as it does here)
//   /version-test/…                  Bubble's preview addresses, which work the same way
// Those links are in emails, chats and search engines, so each one opens the matching page here.
import { CANON, refSlug } from "./format";
import { writeFilters, type FilterState } from "./filters";
import { OLD_PAGES } from "./oldPages";

/** ids.json, written by scripts/postbuild.mjs. */
export type OldIds = { albums: Record<string, string>; composers: Record<string, string>; books: Record<string, string>; composerNames: Record<string, string> };
export type OldMaps = { songs: () => Promise<Record<string, string>>; ids: () => Promise<OldIds> };

const VIEWS = new Set(["home", "browse", "detail", "bible", "library", "playing", "now", "book", "album"]);
const BUBBLE_PREVIEW = /^\/version-test(?=\/|$)/i;
const clean = (pathname: string) => pathname.toLowerCase().replace(BUBBLE_PREVIEW, "").replace(/\/+$/, "") || "/";
const viewOf = (p: URLSearchParams) => p.get("view") || (/^\d+$/.test(p.get("song") || "") ? "detail" : "");

/** Is this an address only the old site used? (All songs here has its own ?view=grid, which is not one.) */
export function isOldLink(pathname: string, search: string): boolean {
  const path = clean(pathname);
  if (BUBBLE_PREVIEW.test(pathname) || path in OLD_PAGES) return true;
  return (path === "/" || path === "/songs") && VIEWS.has(viewOf(new URLSearchParams(search)));
}

/** Where an old link goes now. Anything that can't be matched opens the nearest list rather than an error. */
export async function oldLinkTarget(pathname: string, search: string, maps: OldMaps): Promise<string> {
  const p = new URLSearchParams(search), view = viewOf(p), coll = (p.get("coll") || "").trim();
  const path = clean(pathname);
  if (!VIEWS.has(view)) return OLD_PAGES[path] ?? (path === "/about" ? "/about/" : "/");
  switch (view) {
    case "detail": {
      const slug = (await maps.songs().catch(() => ({}) as Record<string, string>))[p.get("song") || ""];
      return slug ? `/song/${slug}/` : "/songs/";
    }
    case "book": {
      if (!coll) return "/songs/";
      const { books } = await maps.ids();
      const key = books[coll] || (Object.values(books).includes(refSlug(coll)) ? refSlug(coll) : "");
      return key ? `/books/${key}/` : "/songs/";
    }
    case "album": {
      const slug = coll && (await maps.ids()).albums[coll];
      return slug ? `/albums/${slug}/` : "/albums/";
    }
    case "bible": {
      const book = bibleBook(p.get("book") || "");
      // By Bible lists this one under its King James name.
      return book ? `/bible/?${new URLSearchParams({ book: book === "Song of Songs" ? "Song of Solomon" : book })}` : "/bible/";
    }
    case "browse": return browseTarget(p, maps);
    case "library": return "/playlists/";
    default: return p.get("search") === "1" ? "/?search=1" : "/";
  }
}

async function browseTarget(p: URLSearchParams, maps: OldMaps): Promise<string> {
  const list = (k: string) => (p.get(k) || "").split(",").map((x) => x.trim()).filter(Boolean);
  const f: FilterState = {
    book: list("books").map(refSlug), theme: list("themes"), type: list("types"), bible: [], ch: [], play: false, q: "",
    sort: p.get("sort") === "new" ? "added" : p.get("sort") === "book" ? "number" : "title", dir: "asc", view: "list",
  };
  const ref = (p.get("ref") || "").trim(), composer = (p.get("composer") || "").trim();
  const [, name = "", chapter] = ref.match(/^(.*?[a-z])\s*(\d+)?(?:\s*:.*)?$/i) || [];
  const book = bibleBook(name);
  if (book) { f.bible = [book]; if (chapter) f.ch = [`${book} ${chapter}`]; }
  const others = f.book.length + f.theme.length + f.type.length + f.bible.length;
  if (composer) {
    const slug = !others && (await maps.ids().catch(() => null))?.composerNames[composer.toLowerCase()];
    if (slug) return `/composers/${slug}/`;
    f.q = composer; // All songs' text box also matches composers
  } else if (ref && !book && !others) return `/search/?${new URLSearchParams({ q: ref })}`;
  const q = writeFilters(f).toString();
  return `/songs/${q ? `?${q}` : ""}`;
}

/** A Bible book's name as stored in the database, from any case, or "" if it isn't one. */
function bibleBook(name: string): string {
  const n = name.trim().toLowerCase();
  if (n === "psalms") return "Psalm";
  if (n === "song of solomon") return "Song of Songs";
  return CANON.find((b) => b.toLowerCase() === n) || "";
}
