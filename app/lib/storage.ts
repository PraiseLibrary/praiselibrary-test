// Everything this site keeps in the visitor's browser is read through here.
// What comes back can be anything: written by the old Bubble site, by an older version of this one, or damaged.
// So a reader gets the raw value and must check its shape before using it; nothing is trusted to be the right type.
// The number at the end of each key ("_v1") is its version: use a new one if the shape changes in a way the reader can't accept.

/** The saved value (undefined if there is none, or it isn't readable), and whether the browser is blocking storage. */
export function readSaved(key: string): { value: unknown; blocked: boolean } {
  let text: string | null;
  try { text = localStorage.getItem(key); } catch { return { value: undefined, blocked: true }; }
  if (!text) return { value: undefined, blocked: false };
  try { return { value: JSON.parse(text), blocked: false }; } catch { return { value: undefined, blocked: false }; }
}

/** Returns false if the browser refused (storage blocked or full). */
export function writeSaved(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
/** A song or recording id as a number, from a number or text ("166"); null if it isn't one. */
export function toId(x: unknown): number | null {
  const n = typeof x === "number" ? x : typeof x === "string" && /^\d+$/.test(x.trim()) ? Number(x) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
