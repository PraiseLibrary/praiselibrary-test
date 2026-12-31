// Which songs go with a Bible reading. Plain TypeScript with no imports from the app, because the checks run before each
// publish (tests/pages.mjs) use it directly.
type Refs = { r: string };

/** The chapters a reading covers: "Revelation 3–4" → Revelation 3, Revelation 4; "Psalm 23" → Psalm 23;
 *  "Ruth 4–1 Samuel 2" (crossing books) → Ruth 4 and 1 Samuel 1–2 can't be expanded without chapter counts,
 *  so only the named end chapters are used. */
export function chaptersOf(label: string): string[] {
  const t = label.replace(/\s+/g, " ").trim().replace(/^Psalms\b/, "Psalm");
  const m = t.match(/^(.+?) (\d+)(?::\d+(?:[-–]\d+)?)?(?:\s*[-–]\s*(?:(.+?) )?(\d+))?$/);
  if (!m) return [t];
  const [, book, a, book2, b] = m;
  const from = Number(a);
  if (!b) return [`${book} ${from}`];
  if (book2 && book2 !== book) return [`${book} ${from}`, `${book2} ${b}`];
  const to = Number(b);
  if (!(to >= from) || to - from > 40) return [`${book} ${from}`];
  return Array.from({ length: to - from + 1 }, (_, i) => `${book} ${from + i}`);
}

/** Songs for a reading, from the search index saved on the phone (no database call; works offline).
 *  The same rule as the database's count: "Jude" takes the whole book, and "Psalm 119:41–80" leaves out songs
 *  that name other verses of the chapter only. */
export function songsForReading<E extends Refs>(idx: { songs: E[] }, label: string): E[] {
  const want = new Set(chaptersOf(label));
  const wholeBook = /\d$/.test(label.trim()) ? null : label.trim();
  const part = label.match(/:(\d+)\s*[-–]\s*(\d+)$/);
  const matches = (ref: string) => {
    const chapter = ref.replace(/:.*$/, "");
    if (wholeBook) return chapter.replace(/ \d+$/, "") === wholeBook;
    if (!want.has(chapter)) return false;
    const v = part && ref.match(/:(\d+)(?:-(\d+))?$/);
    return !v || (Number(v[1]) <= Number(part![2]) && Number(v[2] ?? v[1]) >= Number(part![1]));
  };
  return idx.songs.filter((e) => e.r.split(",").some((x) => matches(x.trim())));
}
