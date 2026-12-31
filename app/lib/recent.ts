// "Recently viewed": the last songs opened in this browser (localStorage "pl_recent_v1").
// The Bubble site used the same key for a plain list of song ids; those are looked up in the search index.
import type { Card } from "../data/types";
import { entryToCard, loadIndex } from "./localSearch";
import { isRecord, readSaved, toId, writeSaved } from "./storage";

const KEY = "pl_recent_v1";
const MAX = 12;
type Saved = Card | number;
const idOf = (x: Saved) => (typeof x === "number" ? x : x.id);

function read(): Saved[] {
  const { value } = readSaved(KEY);
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>(), out: Saved[] = [];
  for (const x of value) {
    const id = toId(isRecord(x) ? x.id : x);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const whole = isRecord(x) && typeof x.slug === "string" && !!x.slug && typeof x.title === "string" && !!x.title;
    out.push(whole ? ({ ...x, id } as unknown as Card) : id);
  }
  return out;
}

export function rememberSong(c: Card) {
  writeSaved(KEY, [c, ...read().filter((x) => idOf(x) !== c.id)].slice(0, MAX));
}

/** Gives the songs known now, then again once any bare ids have been looked up. */
export async function loadRecent(show: (songs: Card[]) => void) {
  const saved = read(), known = saved.filter((x): x is Card => typeof x !== "number");
  show(known);
  if (known.length === saved.length) return;
  const index = await loadIndex();
  if (!index) return; // no connection: the ids stay saved for next time
  const byId = new Map(index.songs.map((e) => [e.i, e]));
  const songs = read().flatMap((x) => (typeof x !== "number" ? [x] : byId.has(x) ? [entryToCard(byId.get(x)!)] : [])).slice(0, MAX);
  writeSaved(KEY, songs);
  show(songs);
}
