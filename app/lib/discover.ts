// "Discover another song" on Home's Song for the day card. The songs found are kept, in order, for as long as
// the browser tab stays open, so a visitor can step back and forward through them, open one, and come back.
// Position 0 is always Song for the day; 1 is the first song discovered.
import { useSyncExternalStore } from "react";
import type { Card } from "../data/types";

export type DayCard = Card & { refs?: string };
type State = { day: number; found: DayCard[]; at: number };

const KEY = "pl_discover_v1";
const START: State = { day: 0, found: [], at: 0 };
let state: State | null = null;
const listeners = new Set<() => void>();

function read(): State {
  if (state) return state;
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    state = s && Array.isArray(s.found) && Number.isInteger(s.at) && s.found.every((x: DayCard) => x?.id && x.slug && x.title) ? { ...s, at: Math.min(Math.max(0, s.at), s.found.length) } : START;
  } catch { state = START; }
  return state!;
}
function write(next: State) {
  state = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* kept in memory only */ }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

// Every song it can draw from (discover.json, written by scripts/postbuild.mjs). Fetched when the button is about
// to be pressed; until it arrives, the day's own short list from the page is used.
let pool: DayCard[] | null = null;
let loading = false;
export function loadPool() {
  if (pool || loading || typeof window === "undefined") return;
  loading = true;
  fetch(`${import.meta.env.BASE_URL}discover.json`).then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((d: DayCard[]) => { if (d.length) pool = d; }).catch(() => {}).finally(() => { loading = false; });
}

/** `daily`: Song for the day, then a few spare songs. */
export function useDiscover(daily: DayCard[]) {
  const s = useSyncExternalStore(subscribe, read, () => START);
  const today = daily[0]?.id ?? 0;
  // A tab left open overnight starts on the new Song for the day, with yesterday's finds still a step forward.
  const at = s.day === today ? s.at : 0;
  const go = (to: number) => write({ day: today, found: s.found, at: Math.min(Math.max(0, to), s.found.length) });
  return {
    song: at ? s.found[at - 1] : daily[0],
    at,
    found: s.found.length,
    back: () => go(at - 1),
    forward: () => go(at + 1),
    home: () => go(0),
    another: () => {
      loadPool();
      const known = new Set([today, ...s.found.map((x) => x.id)]);
      const fresh = (pool || daily).filter((x) => !known.has(x.id));
      const pick = fresh[Math.floor(Math.random() * fresh.length)];
      if (pick) write({ day: today, found: [...s.found, pick], at: s.found.length + 1 });
      // Nothing new left (every song seen, or offline with only the short list): revisit an earlier one.
      else if (s.found.length) go(1 + ((at + Math.floor(Math.random() * (s.found.length - 1))) % s.found.length));
    },
  };
}
