// Where each song can be heard, for a playlist's columns of site icons and for taking the playlist to
// another service. Built by scripts/postbuild.mjs, so it must stay plain TypeScript with no imports.

type Recording = { resource_id: number; song_id: number; source: string | null; resource_type: string | null; source_rank: number | null; title: string | null; artist_name: string | null; external_link: string | null; section: string | null };
type SongName = { id: number; title: string; composers: string | null };
type AlbumArtist = { song_id: number; artist: string | null };

/** l: the song's best sung recording on each site, as site key → [resource id, link] · n: "Artist - Title", if it has been released */
export type SongLinks = { l: Record<string, [number, string]>; n?: string };

const RELEASE = /spotify\.com|music\.apple\.com|bandcamp\.com/i;
const BOOK_LABEL = /\s*\((?:orange|blue|purple|green)[^)]*\)\s*$/i;
// Bandcamp names are sometimes web handles ("stephtappouras"), which no other service would recognise.
const realName = (a: string | null) => (a && !/^[a-z0-9_-]+$/.test(a) ? a : "");
// Apple Music's names are the most reliable, then Spotify's, then Bandcamp's.
const trust = (link: string) => (/apple/i.test(link) ? 0 : /spotify/i.test(link) ? 1 : 2);

/** `types`: the kinds a playlist may play, best first (PLAYLIST_TYPES). `keyOf`: a recording's site key (sourceKey). */
export function songLinks(recordings: Recording[], songs: SongName[], albums: AlbumArtist[], types: string[], keyOf: (source: string | null, link: string) => string): Record<number, SongLinks> {
  const order = (r: Recording) => types.indexOf(r.resource_type!) * 100 + (r.source_rank ?? 9);
  const bySong = new Map<number, Recording[]>();
  for (const r of recordings
    .filter((x) => x.external_link && x.section === "Listen" && types.includes(x.resource_type || ""))
    .sort((a, b) => order(a) - order(b) || a.resource_id - b.resource_id)) bySong.set(r.song_id, [...(bySong.get(r.song_id) || []), r]);
  const albumArtist = new Map(albums.filter((a) => a.artist).map((a) => [a.song_id, a.artist!]));

  const out: Record<number, SongLinks> = {};
  for (const song of songs) {
    const list = bySong.get(song.id);
    if (!list) continue;
    const entry: SongLinks = { l: {} };
    for (const r of list) {
      const key = keyOf(r.source, r.external_link!);
      if (key) entry.l[key] ??= [r.resource_id, r.external_link!];
    }
    const released = list.filter((r) => RELEASE.test(r.external_link!)).sort((a, b) => trust(a.external_link!) - trust(b.external_link!));
    if (released.length) {
      const artist = released.map((r) => realName(r.artist_name)).find(Boolean) || albumArtist.get(song.id) || song.composers || "";
      const title = (released[0].title || song.title).replace(BOOK_LABEL, "");
      entry.n = artist ? `${artist} - ${title}` : title;
    }
    out[song.id] = entry;
  }
  return out;
}
