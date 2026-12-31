// Parts of pages that depend on the day or on this visitor, so they are filled in once the page is running.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { bibleBookOf, refSlug } from "../lib/format";
import { entryToCard, loadIndex, type Index } from "../lib/localSearch";
import { chaptersOf, dayName, loadPlan, readingsFor, songsForReading, ymd } from "../lib/readings";
import { loadRecent } from "../lib/recent";
import { SongRow } from "./SongRow";
import { Icon } from "./Icons";
import type { Card } from "../data/types";

/** Today's Bible readings (Bible Companion plan). Each reading with songs opens to list them. */
export function Readings({ chapters }: { chapters?: string[] }) {
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof loadPlan>> | "loading">("loading");
  const [index, setIndex] = useState<Index | null>(null);
  const [today] = useState(() => ymd(new Date()));
  const [day, setDay] = useState(today);
  useEffect(() => { loadPlan().then(setPlan); loadIndex().then(setIndex); }, []);
  const rows = useMemo(() => (plan && plan !== "loading" ? readingsFor(plan, day) : []).map((label) => ({ label, songs: index && songsForReading(index, label).map(entryToCard) })), [plan, index, day]);
  // The page is built ahead, so it can't know the day: the card is there from the start at its usual height, and is filled in.
  const waiting = plan === "loading";
  if (!waiting && !rows.length) return null;
  const step = (n: number) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); setDay(ymd(d)); };
  return (
    <section className={`card readings${waiting ? " waiting" : ""}`} aria-busy={waiting}>
      <div className="readings-head">
        <h2 className="label">{day === today ? "Today's readings" : "Readings"} · {waiting ? "Friday 1 January" : dayName(day)}</h2>
        <div className="readings-nav">
          <button type="button" className="btn sq" onClick={() => step(-1)} aria-label="Previous day">‹</button>
          <input type="date" className="input" value={waiting ? "" : day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Choose a day" />
          <button type="button" className="btn sq" onClick={() => step(1)} aria-label="Next day">›</button>
          {day !== today && <button type="button" className="linkbtn" onClick={() => setDay(today)}>Today</button>}
        </div>
      </div>
      <ul className="plain">
        {waiting && [1, 2, 3].map((n) => <li key={n} />)}
        {rows.map((r) => (
          <li key={`${day}-${r.label}`}>
            {r.songs?.length ? <ReadingSongs label={r.label} songs={r.songs} pages={chapters} /> : <span>{r.label}{r.songs && <span className="muted small"> · no songs yet</span>}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReadingSongs({ label, songs, pages }: { label: string; songs: Card[]; pages?: string[] }) {
  const [open, setOpen] = useState(false);
  // A reading is often a range ("Revelation 3–4"): link to each of its chapters that has a page.
  // A one-chapter or short book is named without a number ("Jude"): all of its chapters.
  const links = /\d$/.test(label.trim()) ? chaptersOf(label).filter((c) => !pages || pages.includes(c)) : (pages || []).filter((c) => bibleBookOf(c) === label.trim());
  return (
    <div className="reading">
      <button type="button" className="reading-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{label}</strong> <span className="muted small">· {songs.length} song{songs.length > 1 ? "s" : ""}</span> <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <>
          <ul className="songlist">{songs.map((c) => <SongRow key={c.id} s={c} />)}</ul>
          {links.length > 0 && <p className="small">All songs on {links.map((c, i) => <span key={c}>{i > 0 && " · "}<Link to={`/bible/${refSlug(c)}/`}>{c}</Link></span>)}</p>}
        </>
      )}
    </div>
  );
}

// ---- Recently viewed (kept in this browser only) ----
export function RecentlyViewed() {
  const [list, setList] = useState<Card[]>([]);
  useEffect(() => {
    let current = true;
    loadRecent((songs) => { if (current) setList(songs); });
    return () => { current = false; };
  }, []);
  if (!list.length) return null;
  return (
    <section>
      <h2 className="label">Recently viewed</h2>
      <ul className="songlist">{list.slice(0, 6).map((c) => <SongRow key={c.id} s={c} />)}</ul>
    </section>
  );
}

/** Share button: the phone's share sheet where available, otherwise copy the link. */
export function ShareButton({ title, text }: { title: string; text: string }) {
  const [done, setDone] = useState("");
  const share = async () => {
    const url = location.href.split("?")[0];
    try {
      if (navigator.share) { await navigator.share({ title, text, url }); return; }
      await navigator.clipboard.writeText(url); setDone("Link copied");
    } catch { /* cancelled */ }
    setTimeout(() => setDone(""), 2500);
  };
  return (
    <button type="button" className="btn ghost" onClick={share}>
      <Icon name="share" />
      {done || "Share"}
    </button>
  );
}
