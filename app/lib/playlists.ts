// Browser-only playlists (until sign-in exists). Same storage key and shape as the Bubble site
// (localStorage "pl_lists_v1"), so lists made there carry over once both sites share an address.
//   [{ id, n: name, s: [items] }]
//   item = { s: songId }                                       whole song (plays its default recording)
//        | { s, r: resourceId, d: "source · type", t: type, u: url }   one particular recording
// Extra fields added here (ignored by the Bubble site): g slug, ti title, l book label, i image, c composers, pu song's default play url.
import { useEffect, useState } from "react";
import { appStarted } from "./hydrated";
import type { Index } from "./localSearch";
import { isRecord, readSaved, toId, writeSaved } from "./storage";

export type PItem = { s: number; r?: number; d?: string; t?: string; u?: string; g?: string; ti?: string; l?: string | null; i?: string | null; c?: string; pu?: string | null };
export type PList = { id: string; n: string; s: PItem[] };

const KEY = "pl_lists_v1";
let memory: PList[] | null = null; // fallback when the browser blocks storage
export let storageBlocked = false;

export const itemKey = (it: PItem) => (it.r ? `${it.s}r${it.r}` : String(it.s));
const safeUrl = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);

// The Bubble site saved song and recording ids as text (and at first as bare ids); this site matches them as numbers.
function cleanItem(x: unknown): PItem | null {
  const { s, r, ...rest } = isRecord(x) ? x : { s: x };
  const song = toId(s), res = toId(r);
  return song ? { ...rest, s: song, ...(res ? { r: res } : {}) } : null;
}
function cleanList(x: unknown): PList | null {
  if (!isRecord(x) || !x.id) return null;
  return { id: String(x.id), n: String(x.n || "Playlist"), s: (Array.isArray(x.s) ? x.s : []).map(cleanItem).filter((i): i is PItem => !!i) };
}

export function loadLists(): PList[] {
  if (memory) return memory;
  const { value, blocked } = readSaved(KEY);
  if (blocked) { storageBlocked = true; return (memory = []); }
  return Array.isArray(value) ? value.map(cleanList).filter((l): l is PList => !!l) : [];
}
function save(lists: PList[]) {
  if (writeSaved(KEY, lists)) memory = null;
  else { storageBlocked = true; memory = lists; }
  window.dispatchEvent(new Event("pl-lists"));
}

export function createList(name: string): PList {
  const lists = loadLists();
  const l = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: name.trim().slice(0, 80) || "My playlist", s: [] };
  save([...lists, l]);
  return l;
}
export function deleteList(id: string) { save(loadLists().filter((l) => l.id !== id)); }
export function renameList(id: string, name: string) { save(loadLists().map((l) => (l.id === id ? { ...l, n: name.trim().slice(0, 80) || l.n } : l))); }
/** Adds an item; returns false if it was already there. */
export function addItem(id: string, item: PItem): boolean {
  const lists = loadLists();
  const l = lists.find((x) => x.id === id);
  if (!l) return false;
  const clean = { ...item, u: safeUrl(item.u), pu: safeUrl(item.pu ?? undefined) ?? null };
  if (l.s.some((x) => itemKey(x) === itemKey(clean))) return false;
  l.s.push(clean);
  save(lists);
  return true;
}
export function removeItem(id: string, key: string) { save(loadLists().map((l) => (l.id === id ? { ...l, s: l.s.filter((x) => itemKey(x) !== key) } : l))); }
export function moveItem(id: string, key: string, by: -1 | 1) {
  save(loadLists().map((l) => {
    if (l.id !== id) return l;
    const s = [...l.s], i = s.findIndex((x) => itemKey(x) === key), j = i + by;
    if (i < 0 || j < 0 || j >= s.length) return l;
    [s[i], s[j]] = [s[j], s[i]];
    return { ...l, s };
  }));
}
const incomplete = (x: PItem) => !x.ti || !x.g;
/** Does any playlist hold songs saved by the Bubble site, which kept ids only? */
export const needDetails = (lists: PList[]) => lists.some((l) => l.s.some(incomplete));
/** Fills in their titles, addresses and pictures from the search index saved on the phone (no database call). */
export function fillDetails(index: Index) {
  const byId = new Map(index.songs.map((e) => [e.i, e]));
  let changed = false;
  const lists = loadLists().map((l) => ({ ...l, s: l.s.map((x) => {
    const e = incomplete(x) ? byId.get(x.s) : undefined;
    if (!e) return x;
    changed = true;
    return { ...x, g: e.s, ti: e.t, l: e.l || null, i: e.a || null, c: e.n, pu: e.p || null };
  }) }));
  // Saving redraws the page, so save only a real change.
  if (changed) save(lists);
}

/** React hook: the current lists, kept in step across tabs and components. */
export function useLists(): PList[] {
  const [lists, setLists] = useState<PList[]>(() => (appStarted() ? loadLists() : []));
  useEffect(() => {
    const read = () => setLists(loadLists());
    read();
    window.addEventListener("pl-lists", read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener("pl-lists", read); window.removeEventListener("storage", read); };
  }, []);
  return lists;
}
