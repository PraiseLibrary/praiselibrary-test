// Daily Bible readings (Bible Companion plan) and the songs that go with them. Both come from files saved with the
// site, so the readings work offline and need nothing from the database.
export { chaptersOf, songsForReading } from "./readingSongs";

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ---- The plan (readings.json, built daily): "MM-DD" → that day's readings ----
type Plan = Record<string, string[]>;
let loading: Promise<Plan | null> | null = null;
export function loadPlan(): Promise<Plan | null> {
  loading ??= fetch(`${import.meta.env.BASE_URL}readings.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).catch(() => { loading = null; return null; });
  return loading;
}
/** `day` is "YYYY-MM-DD". 29 February has no readings of its own, so it repeats the 28th, as the database does. */
export const readingsFor = (plan: Plan, day: string) => plan[day.slice(5)] || (day.slice(5) === "02-29" ? plan["02-28"] : undefined) || [];

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const dayName = (day: string) => { const d = new Date(`${day}T12:00:00`); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
