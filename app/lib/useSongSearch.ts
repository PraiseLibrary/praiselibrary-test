// Song search used by the search pop-up and the big search bar on Home.
// Results come first from the index saved on the phone (instant, works with no signal), then from the
// database search (spelling mistakes, synonyms such as "memorial", words in the lyrics), which replaces them when it
// answers. The database is left alone when it could add nothing (phoneIsEnough) or has already answered.
import { useEffect, useState } from "react";
import { rpc } from "./supabase";
import { loadIndex, phoneIsEnough, searchLocal, type Hit, type Index } from "./localSearch";

export type BookHit = { key: string; title: string; short: string };

const QUICK = 30; // enough for the search boxes
const PAGE = 200; // the most the database returns at once
const WAIT = 350; // ms after the last letter before asking the database

// The database's answers during this visit, so going back, retyping or pressing Enter doesn't ask again.
const answers = new Map<string, Hit[]>();
const keyFor = (term: string, all: boolean) => `${all ? "all" : "quick"} ${term.toLowerCase()}`;
function answered(term: string, all: boolean): Hit[] | undefined {
  const every = answers.get(keyFor(term, true)), quick = answers.get(keyFor(term, false));
  if (all) return every || (quick && quick.length >= (quick[0]?.total_count ?? 0) ? quick : undefined);
  return quick || every?.slice(0, QUICK);
}

/** `all` fetches every match (the results page); otherwise the first 30. */
export function useSongSearch(q: string, all = false) {
  const [index, setIndex] = useState<Index | null>(null);
  const [server, setServer] = useState<{ q: string; hits: Hit[] } | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => { loadIndex().then(setIndex); }, []);

  const term = q.trim();
  useEffect(() => {
    if (!term) { setServer(null); setPending(false); return; }
    const known = answered(term, all);
    if (known) { setServer({ q: term, hits: known }); setPending(false); return; }
    const ac = new AbortController();
    setPending(true);
    const t = setTimeout(async () => {
      try {
        const phone = await loadIndex();
        if (ac.signal.aborted) return;
        if (!phone || !phoneIsEnough(phone, term, all)) {
          const ask = (offset: number) => rpc<Hit[]>("cm_search_songs_v3", { p_q: term, p_limit: String(all ? PAGE : QUICK), p_offset: String(offset) }, ac.signal);
          let hits = await ask(0);
          while (all && hits.length > 0 && hits.length < (hits[0].total_count ?? 0)) {
            const next = await ask(hits.length);
            if (!next.length) break;
            hits = hits.concat(next);
          }
          if (answers.size > 100) answers.clear();
          answers.set(keyFor(term, all), hits);
          setServer({ q: term, hits });
        }
      } catch { /* keep the phone's results */ }
      if (!ac.signal.aborted) setPending(false);
    }, WAIT);
    return () => { clearTimeout(t); ac.abort(); };
  }, [term, all]);

  const local = index && term ? searchLocal(index, term, all ? Infinity : QUICK) : { hits: [] as Hit[], books: [] as BookHit[] };
  // Prefer the database's answer for this exact text once it has one, unless it found nothing the phone did.
  const useServer = server && server.q === term && (server.hits.length > 0 || local.hits.length === 0);
  const hits = useServer ? server!.hits : local.hits;
  return {
    term,
    books: local.books,
    hits,
    main: hits.filter((h) => !String(h.match_kind || "").startsWith("lyric")),
    other: hits.filter((h) => String(h.match_kind || "").startsWith("lyric")),
    searching: !!term && !index && !server,
    pending: !!term && pending,
    /** There may be matches beyond the ones returned here. */
    capped: !all && (hits.length >= QUICK || (!!useServer && (hits[0]?.total_count ?? 0) > hits.length)),
    nothing: !!term && hits.length === 0 && local.books.length === 0 && !pending && !!(index || server),
  };
}
