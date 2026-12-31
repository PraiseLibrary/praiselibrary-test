import { setNowPlaying } from "../player/embedguard";
import { track } from "./analytics";
// Starts a recording in the floating player and records the play for the listening stats.
import { counting } from "../site";
import { rpc } from "./supabase";

export type PlayItem = { songId: number; slug: string; title: string; composers?: string; label?: string | null; url: string; resourceId?: number;
  /** Start from the beginning even if this recording is already playing (moving through a playlist). */
  restart?: boolean };

export function visitorId() {
  try {
    let v = localStorage.getItem("pl_visitor");
    if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("pl_visitor", v); }
    return v;
  } catch { return ""; }
}

export function playItem(p: PlayItem) {
  if (typeof window === "undefined" || !p.url) return;
  const sub = [p.composers, p.label].filter(Boolean).join(" · ");
  const P = window.CMPlayer as unknown as { url?: string | null; playing?: boolean } | undefined;
  const already = P?.url === p.url && !!P.playing && !p.restart; // pressed again while it plays: not another play
  window.CMPlayer?.load({ url: p.url, title: p.title, sub, href: `/song/${p.slug}/`, restart: p.restart });
  setNowPlaying(p.url, p.songId);
  if (already) return;
  track("pl_play", { song_id: p.songId, song_slug: p.slug, resource_id: p.resourceId, source: p.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0] });
  // Count plays only at the site's own address, not on test copies.
  if (counting()) {
    rpc("cm_track_event", { p_event: "play", p_song_id: String(p.songId), p_resource_id: p.resourceId ? String(p.resourceId) : "", p_visitor: visitorId() }).catch(() => {});
  }
}

/** Records that a visitor opened a resource link (same "click" event the Bubble site sends). */
export function trackClick(songId: number, resourceId: number) {
  if (!counting()) return;
  rpc("cm_track_event", { p_event: "click", p_song_id: String(songId), p_resource_id: String(resourceId), p_visitor: visitorId() }).catch(() => {});
}
