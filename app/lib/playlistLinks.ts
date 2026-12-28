// Which sites each song in a playlist is on (playlist-export.json, built daily by app/lib/exportData.ts).
import { useEffect, useState } from "react";
import type { SongLinks } from "./exportData";
import { PLAYLIST_TYPES } from "./playlistPick";
import type { PItem } from "./playlists";
import { hostOf, keyOfHost, keyOfName } from "./sources";

export type Links = Record<string, SongLinks>;
export type Cell = { key: string; url: string | null; resourceId?: number };

/** A playlist's columns, in order. Songs on any other site share one last column. */
export const COLUMNS = ["youtube", "spotify", "applemusic", "bandcamp", "vimeo"];
export const OTHER = "other";
/** Always shown, even when no song is there, so a gap in the column can be seen. */
const ALWAYS = new Set(["youtube", "spotify", "applemusic"]);

let saved: Links | null = null;
let loading: Promise<Links> | null = null;
function load() {
  loading ??= fetch(`${import.meta.env.BASE_URL}playlist-export.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((d: Links) => (saved = d));
  loading.catch(() => { loading = null; });
  return loading;
}
/** Fetched as the playlist opens, because phones only allow copying during the tap itself. */
export function useLinks() {
  const [links, setLinks] = useState<Links | null>(saved);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!links) load().then(setLinks, () => setFailed(true)); }, [links]);
  return { links, failed };
}

/** The page a recording is on, worked out from the address it plays from. Bandcamp's can't be. */
function pageOf(embed: string): string | null {
  const id = (re: RegExp) => embed.match(re)?.[1];
  const host = hostOf(embed);
  if (/youtu/.test(host)) { const v = youtubeId(embed); return v ? `https://www.youtube.com/watch?v=${v}` : embed; }
  if (/vimeo/.test(host)) { const v = id(/\/video\/(\d+)/), h = id(/[?&]h=(\w+)/); return v ? `https://vimeo.com/${v}${h ? `/${h}` : ""}` : embed; }
  if (/spotify/.test(host)) return embed.replace("/embed/", "/");
  if (/apple/.test(host)) return embed.replace("//embed.", "//");
  if (/bandcamp/.test(host)) return /EmbeddedPlayer/i.test(embed) ? null : embed;
  return embed.replace(/\/preview(\?.*)?$/, "/view");
}
export const youtubeId = (url: string) => url.match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/)?.[1];
export const spotifyTrack = (url: string) => url.match(/spotify\.com\/(?:intl-[\w-]+\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})/)?.[1];

/** Every site a playlist item is on. A backing track or other accompaniment is only where it was added from;
 *  a sung recording counts wherever that song can be heard. */
export const isSung = (it: PItem) => !it.r || PLAYLIST_TYPES.includes(it.t || "");
export function cellsOf(it: PItem, links: Links | null): Cell[] {
  const l = (isSung(it) ? links?.[it.s]?.l : null) || {};
  const out = new Map<string, Cell>(Object.entries(l).map(([key, [resourceId, url]]) => [key, { key, url, resourceId }]));
  if (it.r && it.u) {
    const key = keyOfName((it.d || "").split(" · ")[0]) || keyOfHost(hostOf(it.u));
    const listed = links?.[it.s]?.l?.[key];
    out.set(key, { key, url: (listed?.[0] === it.r && listed[1]) || pageOf(it.u) || listed?.[1] || null, resourceId: it.r });
  }
  return [...out.values()];
}
export const columnOf = (key: string) => (COLUMNS.includes(key) ? key : OTHER);

/** The columns this playlist needs, with how many of its songs are in each. */
export function columnsFor(rows: Cell[][]) {
  const count = (c: string) => rows.filter((cells) => cells.some((x) => columnOf(x.key) === c)).length;
  return [...COLUMNS, OTHER].map((key) => ({ key, count: count(key) })).filter((c) => c.count || ALWAYS.has(c.key));
}
