// Under an open playlist: how to make the same playlist on each site its songs are on. Every site needs a
// different way, because none of them lets a site of this size save a playlist to someone's account.
import { useEffect, useState } from "react";
import { isSung, spotifyTrack, youtubeId, type Cell, type Links } from "../lib/playlistLinks";
import type { PList } from "../lib/playlists";
import { Icon } from "./Icons";
import { SourceIcon } from "./SourceIcon";

type Copied = { to: "Copy for Spotify" | "Spotify" | "Apple Music"; text: string; count: number; ok: boolean; missing: string[] };
const TUNE = "https://www.tunemymusic.com/transfer/freetext-to-";
const BANDCAMP_HELP = "https://get.bandcamp.help/en/articles/15263150-can-i-create-a-playlist";
const YOUTUBE_MAX = 50; // the most videos YouTube takes in one link
const songs = (n: number) => `${n} song${n === 1 ? "" : "s"}`;

/** Copies within the tap itself, so the list is ready before the other site opens. */
function copyNow(text: string): boolean {
  const back = document.activeElement as HTMLElement | null;
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true;
  box.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  document.body.append(box);
  box.select();
  box.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* shown for copying by hand */ }
  box.remove();
  back?.focus({ preventScroll: true });
  return ok;
}

export function ExportPlaylist({ list, rows, links, failed, onPlay }: { list: PList; rows: Cell[][]; links: Links | null; failed: boolean; onPlay?: () => void }) {
  const [copied, setCopied] = useState<Copied | null>(null);
  useEffect(() => setCopied(null), [list.id, list.s]);
  if (!list.s.length) return null;
  if (!links) return failed ? <p className="muted small">Links for making this playlist on Spotify, Apple Music and YouTube need a connection. Please try again when you're online.</p> : null;

  const total = list.s.length;
  /** One line per song that has what this site needs, and the names of those that don't. */
  const gather = (pick: (i: number) => string | null | undefined) => {
    const lines = new Set<string>(), found = new Set<number>(), missing = new Map<number, string>();
    list.s.forEach((it, i) => { const x = pick(i); if (x) { lines.add(x); found.add(it.s); } else missing.set(it.s, it.ti || "Song"); });
    return { lines: [...lines], count: lines.size, missing: [...missing].filter(([id]) => !found.has(id)).map(([, name]) => name) };
  };
  const on = (key: string, i: number) => rows[i]?.find((c) => c.key === key)?.url;
  const number = (key: string) => rows.filter((r) => r.some((c) => c.key === key)).length;
  const yt = gather((i) => youtubeId(on("youtube", i) || ""));
  const sp = gather((i) => { const t = spotifyTrack(on("spotify", i) || ""); return t && `spotify:track:${t}`; });
  const names = gather((i) => (isSung(list.s[i]) ? links[list.s[i].s]?.n : null));
  const copy = (to: Copied["to"], g: typeof names, e?: React.MouseEvent) => {
    const text = g.lines.join("\n"), ok = copyNow(text);
    if (!ok) e?.preventDefault(); // stay here, so the list can be copied by hand first
    setCopied({ to, text, count: g.count, ok, missing: g.missing });
  };
  const tune = (to: string, service: Copied["to"]) => (
    <a className="btn" href={TUNE + to} target="_blank" rel="noopener" onClick={(e) => copy(service, names, e)}>TuneMyMusic <Icon name="out" size={16} width={2} /></a>
  );
  const others = rows.some((r) => r.some((c) => !["youtube", "spotify", "applemusic", "bandcamp", "vimeo"].includes(c.key)));

  return (
    <div className="elsewhere">
      <h3>Make this playlist on another site</h3>
      <ul>
        {yt.count > 0 && (
          <Site k="youtube" name="YouTube" count={number("youtube")} total={total}
            how={yt.count === 1 ? "Opens the song in YouTube." : <>Opens {yt.count > YOUTUBE_MAX ? `the first ${YOUTUBE_MAX}` : `these ${yt.count}`} as one YouTube list. YouTube doesn't keep the list, so come back here to open it again.</>}>
            <a className="btn" href={`https://www.youtube.com/watch_videos?video_ids=${yt.lines.slice(0, YOUTUBE_MAX).join(",")}`} target="_blank" rel="noopener">Open in YouTube <Icon name="out" size={16} width={2} /></a>
          </Site>
        )}
        {(sp.count > 0 || names.count > 0) && (
          <Site k="spotify" name="Spotify" count={number("spotify")} total={total} copied={copied && copied.to !== "Apple Music" ? copied : null}
            how={<>{sp.count > 0 && <><strong>Computer:</strong> copy, make a new playlist in the Spotify app, click its empty space and press Ctrl+V (⌘V on a Mac). </>}<strong>{sp.count > 0 ? "Phone" : "Any device"}:</strong> TuneMyMusic opens with your song list copied. Paste it, sign in to Spotify and check the matches.</>}>
            {sp.count > 0 && <button type="button" className="btn" onClick={() => copy("Copy for Spotify", sp)}>Copy for Spotify</button>}
            {names.count > 0 && tune("spotify", "Spotify")}
          </Site>
        )}
        {names.count > 0 && (
          <Site k="applemusic" name="Apple Music" count={number("applemusic")} total={total} copied={copied?.to === "Apple Music" ? copied : null}
            how={<>TuneMyMusic opens with your song list copied. Paste it, sign in to Apple Music and check the matches.{names.count > number("applemusic") && ` It looks for all ${names.count} released songs, as some may be there without a link here.`}</>}>
            {tune("apple-music", "Apple Music")}
          </Site>
        )}
        {number("bandcamp") > 0 && (
          <Site k="bandcamp" name="Bandcamp" count={number("bandcamp")} total={total}
            how={<>Playlists are made in the Bandcamp app, from songs you have bought. The icons above open each song.</>}>
            <a className="btn" href={BANDCAMP_HELP} target="_blank" rel="noopener">How to do it <Icon name="out" size={16} width={2} /></a>
          </Site>
        )}
        {number("vimeo") > 0 && (
          <Site k="vimeo" name="Vimeo" count={number("vimeo")} total={total} how={<>Vimeo can't make a playlist from a list of songs, so play the playlist here instead.</>}>
            {onPlay && <button type="button" className="btn" onClick={onPlay}>Play here</button>}
          </Site>
        )}
      </ul>
      {others && <p className="muted small">Songs on other sites open from their icon above.</p>}
    </div>
  );
}

function Site({ k, name, count, total, how, copied, children }: { k: string; name: string; count: number; total: number; how: React.ReactNode; copied?: Copied | null; children: React.ReactNode }) {
  return (
    <li>
      <SourceIcon k={k} size={28} />
      <div className="site-text">
        <strong>{name}</strong> <span className="muted small">{count} of {songs(total)}</span>
        <p className="small">{how}</p>
      </div>
      <div className="site-go">{children}</div>
      <div role="status" className="site-copied small">{copied && <CopiedNote c={copied} />}</div>
    </li>
  );
}

function CopiedNote({ c }: { c: Copied }) {
  const app = c.to === "Copy for Spotify";
  return (
    <>
      <p>
        <strong>{c.ok ? `Copied ${songs(c.count)}.` : "Your browser blocked the copy, so copy this list by hand."}</strong>{" "}
        {app ? "Paste into a new playlist in the Spotify app on a computer. This doesn't work in the phone app."
          : c.ok ? "Now paste into TuneMyMusic."
          : <>Then paste it into <a href={TUNE + (c.to === "Spotify" ? "spotify" : "apple-music")} target="_blank" rel="noopener">TuneMyMusic</a>.</>}
      </p>
      <textarea className="input" readOnly rows={Math.min(6, c.count)} value={c.text} aria-label="The copied list" onFocus={(e) => e.target.select()} />
      {c.missing.length > 0 && <p className="muted">Left out ({app ? "no Spotify link" : "no release found"}): {c.missing.join(", ")}.</p>}
    </>
  );
}
