import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { seo } from "../lib/seo";
import { cleanLine } from "../lib/format";
import { createList, deleteList, detailsNow, fillIn, itemKey, loadDetails, moveItem, removeItem, renameList, storageBlocked, useLists, type PList } from "../lib/playlists";
import { loadPicks, picksReady, playQueue, toQueueItem } from "../lib/queue";
import { PLAYLIST_NOTICE } from "../components/AddToPlaylist";
import { RecentlyViewed } from "../components/Live";
import { ExportPlaylist } from "../components/ExportPlaylist";
import { SourceIcon } from "../components/SourceIcon";
import { sourceName } from "../lib/sources";
import { OTHER, cellsOf, columnOf, columnsFor, useLinks } from "../lib/playlistLinks";
import { trackClick } from "../lib/play";
import { Art, PlayIcon } from "../components/SongRow";

export function meta() {
  return [...seo({ title: "Your playlists | Praise Library", description: "Playlists of Christadelphian songs, saved in this browser.", path: "/playlists/" }), { name: "robots", content: "noindex" }];
}

export default function Playlists() {
  const saved = useLists(); // ids only; the rest is looked up below
  // Which playlist is open is kept with this step of the browser's history, so Back from a song finds it open again.
  const navigate = useNavigate();
  const { state, search } = useLocation();
  const openId = (state as { list?: string } | null)?.list ?? null;
  const setOpenId = (id: string | null) => navigate({ search }, { replace: true, preventScrollReset: true, state: id ? { list: id } : null });
  const [name, setName] = useState("");
  const [, setPicked] = useState(false); // redraw once the playlist recordings are known
  useEffect(() => { loadPicks().then(() => setPicked(true)); }, []);
  const [details, setDetails] = useState(detailsNow);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const any = saved.length > 0;
  useEffect(() => {
    if (!any || details) return;
    let current = true;
    setFailed(false);
    loadDetails().then((d) => { if (current) { setDetails(d); setFailed(!d); } });
    return () => { current = false; };
  }, [any, details, tries]);
  const lists = useMemo(() => fillIn(saved, details), [saved, details]);
  const open = lists.find((l) => l.id === openId) || null;
  const lookup: Lookup = details ? "done" : failed ? "failed" : "loading";
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Praise Library</Link> › <span aria-current="page">Playlists</span></nav>
      <h1>Playlists</h1>
      <p className="notice small">{storageBlocked ? "This browser is blocking storage, so playlists will be lost when you close or refresh the page." : PLAYLIST_NOTICE}</p>
      <form className="goto" onSubmit={(e) => { e.preventDefault(); const l = createList(name); setName(""); setOpenId(l.id); }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New playlist name" aria-label="New playlist name" />
        <button className="btn" type="submit">Create</button>
      </form>
      {lists.length === 0 ? (
        <p className="muted">No playlists yet. On a song page with a recording, use <strong>+ Playlist</strong> to start one.</p>
      ) : (
        <ul className="songlist">
          {lists.map((l) => (
            <li key={l.id} className={`songrow plrow ${l.id === openId ? "on" : ""}`}>
              <Cover list={l} />
              <button type="button" className="songrow-text linkish" onClick={() => setOpenId(l.id === openId ? null : l.id)} aria-expanded={l.id === openId}>
                <span className="songrow-title">{l.n}</span>
                <span className="songrow-sub">{l.s.length} song{l.s.length === 1 ? "" : "s"}</span>
              </button>
              {l.s.some((x) => toQueueItem(x)) && (
                <button type="button" className="iconbtn" aria-label={`Play ${l.n}`} data-warm={l.s.map(toQueueItem).find(Boolean)?.url} onClick={() => playQueue(l.s)}><PlayIcon /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && <OpenList key={open.id} list={open} lookup={lookup} onRetry={() => setTries(tries + 1)} onDeleted={() => setOpenId(null)} />}
      <RecentlyViewed />
    </>
  );
}

function Cover({ list }: { list: PList }) {
  const first = list.s.find((x) => x.i);
  return <Art src={first?.i} color={null} size={48} />;
}

type Lookup = "loading" | "failed" | "done";
const MISSING: Record<Lookup, string> = { loading: "Loading…", failed: "Song details not loaded", done: "This song is no longer in the library" };

function OpenList({ list, lookup, onRetry, onDeleted }: { list: PList; lookup: Lookup; onRetry: () => void; onDeleted: () => void }) {
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(list.n);
  const { links, failed } = useLinks();
  const [editing, setEditing] = useState(false); // phones: the icons make way for the move and remove buttons
  const rows = list.s.map((it) => cellsOf(it, links));
  const cols = columnsFor(rows);
  const playable = list.s.some((it) => toQueueItem(it));

  return (
    <section className={`card plopen${editing ? " editing" : ""}`} style={{ ["--cols" as string]: cols.length }}>
      <div className="bible-head">
        {renaming ? (
          <form className="goto" onSubmit={(e) => { e.preventDefault(); renameList(list.id, newName); setRenaming(false); }}>
            <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Playlist name" autoFocus />
            <button className="btn" type="submit">Save</button>
          </form>
        ) : (
          <h2>{list.n}</h2>
        )}
        <span className="plhead-btns">
          {list.s.length > 0 && <button type="button" className="linkbtn pl-edit" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit songs"}</button>}
          {!renaming && <button type="button" className="linkbtn" onClick={() => setRenaming(true)}>Rename</button>}
          <button type="button" className="linkbtn" onClick={() => { if (confirmDelete(list.n)) { deleteList(list.id); onDeleted(); } }}>Delete</button>
        </span>
      </div>
      {list.s.length === 0 && <p className="muted">Empty. Add songs from their song pages.</p>}
      {lookup === "failed" && list.s.length > 0 && <p className="muted small" role="status">Some song details couldn't be loaded. Your playlist is safe. <button type="button" className="linkbtn" onClick={onRetry}>Try again</button></p>}
      {list.s.length > 0 && (
        <ul className="songlist pl">
          <li className="plhead">
            <span className="pltext muted small">Tap an icon to open the song on that site.</span>
            <span className="plcols" aria-hidden="true">{cols.map((c) => <span key={c.key} className="plcol">{c.key === OTHER ? "Other" : <SourceIcon k={c.key} size={18} />}</span>)}</span>
          </li>
          {list.s.map((it, i) => {
            const k = itemKey(it), q = toQueueItem(it), name = it.ti || "Song";
            return (
              <li key={k} className="plitem">
                <Art src={it.i} color={null} size={44} />
                {it.g ? (
                  <Link to={`/song/${it.g}/`} className="songrow-text pltext">
                    <span className="songrow-title">{name}</span>
                    <span className="songrow-sub">{[it.l?.replace("#", ""), it.r && it.d ? `Recording: ${cleanLine(it.d)}` : null, it.r && !it.u ? "This recording is no longer available" : picksReady() && !q ? "No recording to play" : null].filter(Boolean).join(" · ")}</span>
                  </Link>
                ) : (
                  <span className="songrow-text pltext muted">{MISSING[lookup]}</span>
                )}
                <span className="plcols">
                  {cols.map((c) => {
                    const here = rows[i].filter((x) => columnOf(x.key) === c.key), x = here[0];
                    if (!x) return <span key={c.key} className="plcol none">{links && "·"}</span>;
                    const site = here.map((y) => sourceName(y.key)).join(", ");
                    return x.url ? (
                      <a key={c.key} className="plcol" href={x.url} target="_blank" rel="noopener" title={`Open on ${sourceName(x.key)}`} aria-label={`Open ${name} on ${site}`} onClick={() => x.resourceId && trackClick(it.s, x.resourceId)}><SourceIcon k={x.key} size={22} /></a>
                    ) : <span key={c.key} className="plcol" title={site}><SourceIcon k={x.key} size={22} label /></span>;
                  })}
                </span>
                {q ? <button type="button" className="iconbtn plplay" aria-label={`Play ${name}`} data-warm={q.url} onClick={() => playQueue(list.s, i)}><PlayIcon /></button> : <span className="plplay" />}
                <span className="rowbtns">
                  <button type="button" className="iconbtn ghost small-icon" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => moveItem(list.id, k, -1)}>↑</button>
                  <button type="button" className="iconbtn ghost small-icon" aria-label={`Move ${name} down`} disabled={i === list.s.length - 1} onClick={() => moveItem(list.id, k, 1)}>↓</button>
                  <button type="button" className="iconbtn ghost small-icon" aria-label={`Remove ${name}`} onClick={() => removeItem(list.id, k)}>✕</button>
                </span>
              </li>
            );
          })}
          {links && (
            <li className="plfoot">
              <span className="pltext muted small">Songs on each site, out of {list.s.length}</span>
              <span className="plcols">{cols.map((c) => <span key={c.key} className="plcol"><span className="vh">{c.key === OTHER ? "Other sites" : sourceName(c.key)}: </span>{c.count}</span>)}</span>
            </li>
          )}
        </ul>
      )}
      <ExportPlaylist list={list} rows={rows} links={links} failed={failed} onPlay={playable ? () => playQueue(list.s) : undefined} />
    </section>
  );
}

function confirmDelete(name: string) {
  // A simple confirm keeps this dependency-free; the browser shows its own dialog.
  return typeof window !== "undefined" && window.confirm(`Delete the playlist “${name}”?`);
}
