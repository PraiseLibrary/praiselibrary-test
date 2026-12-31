// Playlists, kept in this browser until sign-in exists. Saved in the form of the database's "Playlists" and "Playlist Songs"
// tables, so an account can take them in as they are: a list has a name and dates, and its songs are ids in order.
//   localStorage "pl_lists_v2" = { v: 2, lists: [{ id, name, created_at, updated_at, items: [{ song_id, resource_id }] }] }
//   resource_id null = the whole song (plays its best sung recording); otherwise that one recording.
// Titles, pictures and links are not saved. They are looked up in search-index.json and recordings.json (both saved offline),
// so a corrected title or link reaches every list.
//
// Lists made before 2027 are under "pl_lists_v1", by this site or by the Bubble site: [{ id, n, s: [items] }] where an item is
// a bare song id or { s: songId, r: resourceId, …copied details }, with ids as numbers or text. The first time, they are
// copied over. The old ones are never changed or removed, so nothing is lost if something goes wrong.
import { useEffect, useState } from "react";
import { appStarted } from "./hydrated";
import { reportProblem } from "./health";
import { loadIndex, type Index } from "./localSearch";
import { isRecord, readSaved, toId, writeSaved } from "./storage";

const KEY = "pl_lists_v2", OLD_KEY = "pl_lists_v1";
export type SavedItem = { song_id: number; resource_id: number | null };
export type SavedList = { id: string; name: string; created_at: string; updated_at: string; items: SavedItem[] };

/** A song in a playlist as pages use it: the ids, then what was looked up.
 *  s song id, r recording id, g slug, ti title, l book label, i image, c composers; for a recording: u address, d "source · type", t type. */
export type PItem = { s: number; r?: number; g?: string; ti?: string; l?: string | null; i?: string | null; c?: string; u?: string; d?: string; t?: string };
export type PList = { id: string; n: string; s: PItem[] };

let memory: SavedList[] | null = null; // fallback when the browser blocks storage
export let storageBlocked = false;

const sameItem = (a: SavedItem, b: SavedItem) => a.song_id === b.song_id && a.resource_id === b.resource_id;
export const itemKey = (it: PItem) => (it.r ? `${it.s}r${it.r}` : String(it.s));
const keyOf = (it: SavedItem) => (it.resource_id ? `${it.song_id}r${it.resource_id}` : String(it.song_id));
const now = () => new Date().toISOString();
const dateOr = (x: unknown, other: string) => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : other);

/** Checks a list from storage, new or old, and returns it in the new form; null if it isn't a list. */
function clean(x: unknown): SavedList | null {
  if (!isRecord(x) || !x.id) return null;
  const items: SavedItem[] = [];
  const saved = x.items ?? x.s;
  for (const it of Array.isArray(saved) ? saved : []) {
    const song_id = toId(isRecord(it) ? it.song_id ?? it.s : it);
    if (!song_id) continue;
    const item = { song_id, resource_id: isRecord(it) ? toId(it.resource_id ?? it.r) : null };
    if (!items.some((y) => sameItem(y, item))) items.push(item);
  }
  const created_at = dateOr(x.created_at, now());
  return { id: String(x.id), name: String(x.name || x.n || "Playlist").slice(0, 80), created_at, updated_at: dateOr(x.updated_at, created_at), items };
}
const cleanAll = (x: unknown) => (Array.isArray(x) ? x.map(clean).filter((l): l is SavedList => !!l) : []);

function load(): SavedList[] {
  if (memory) return memory;
  const { value, blocked } = readSaved(KEY);
  if (blocked) { storageBlocked = true; return (memory = []); }
  if (isRecord(value) && Array.isArray(value.lists)) return cleanAll(value.lists);
  const old = cleanAll(readSaved(OLD_KEY).value);
  if (old.length) writeSaved(KEY, { v: 2, lists: old });
  return old;
}
function save(lists: SavedList[]) {
  if (writeSaved(KEY, { v: 2, lists })) memory = null;
  else { storageBlocked = true; memory = lists; }
  window.dispatchEvent(new Event("pl-lists"));
}
/** Changes one list; `change` returns null to leave it as it is. */
function edit(id: string, change: (l: SavedList) => Partial<SavedList> | null): boolean {
  const lists = load(), l = lists.find((x) => x.id === id), next = l && change(l);
  if (!l || !next) return false;
  save(lists.map((x) => (x === l ? { ...l, ...next, updated_at: now() } : x)));
  return true;
}

export function createList(name: string): { id: string; n: string } {
  const at = now(), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n = name.trim().slice(0, 80) || "My playlist";
  save([...load(), { id, name: n, created_at: at, updated_at: at, items: [] }]);
  return { id, n };
}
export function deleteList(id: string) { save(load().filter((l) => l.id !== id)); }
export function renameList(id: string, name: string) { edit(id, () => { const n = name.trim().slice(0, 80); return n ? { name: n } : null; }); }
/** Adds a song or recording; returns false if it was already there. */
export function addItem(id: string, item: SavedItem): boolean {
  return edit(id, (l) => (l.items.some((x) => sameItem(x, item)) ? null : { items: [...l.items, item] }));
}
export function removeItem(id: string, key: string) { edit(id, (l) => ({ items: l.items.filter((x) => keyOf(x) !== key) })); }
export function moveItem(id: string, key: string, by: -1 | 1) {
  edit(id, (l) => {
    const items = [...l.items], i = items.findIndex((x) => keyOf(x) === key), j = i + by;
    if (i < 0 || j < 0 || j >= items.length) return null;
    [items[i], items[j]] = [items[j], items[i]];
    return { items };
  });
}

// ---- Looking up what isn't saved ----
type Recordings = Record<string, [url: string, name: string, type: string]>;
export type Details = { songs: Map<number, Index["songs"][number]>; recordings: Recordings };
let details: Details | null = null;
let loading: Promise<Details | null> | null = null;
/** Already looked up during this visit? Then a playlist can be drawn complete straight away (Back from a song). */
export const detailsNow = () => details;
export function loadDetails(): Promise<Details | null> {
  loading ??= Promise.all([
    loadIndex(),
    fetch(`${import.meta.env.BASE_URL}recordings.json`).then((r) => (r.ok ? (r.json() as Promise<Recordings>) : Promise.reject(new Error(String(r.status)))))
      .catch((e: Error) => { reportProblem("request", `recordings.json: ${e.message}`); return null; }),
  ]).then(([index, recordings]) => {
    if (!index || !recordings) { loading = null; return null; }
    return (details = { songs: new Map(index.songs.map((e) => [e.i, e])), recordings });
  });
  return loading;
}
export function fillIn(lists: PList[], d: Details | null): PList[] {
  if (!d) return lists;
  return lists.map((l) => ({ ...l, s: l.s.map((x) => {
    const e = d.songs.get(x.s), rec = x.r ? d.recordings[x.r] : undefined;
    return { ...x, ...(e && { g: e.s, ti: e.t, l: e.l || null, i: e.a || null, c: e.n }), ...(rec && { u: rec[0], d: rec[1], t: rec[2] }) };
  }) }));
}

const view = (lists: SavedList[]): PList[] => lists.map((l) => ({ id: l.id, n: l.name, s: l.items.map((x) => (x.resource_id ? { s: x.song_id, r: x.resource_id } : { s: x.song_id })) }));

/** React hook: the current lists (ids only: see fillIn), kept in step across tabs and components. */
export function useLists(): PList[] {
  const [lists, setLists] = useState<PList[]>(() => (appStarted() ? view(load()) : []));
  useEffect(() => {
    const read = () => setLists(view(load()));
    read();
    window.addEventListener("pl-lists", read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener("pl-lists", read); window.removeEventListener("storage", read); };
  }, []);
  return lists;
}
