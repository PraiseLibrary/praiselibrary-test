import { Link, useLoaderData } from "react-router";
import { db } from "../data/db.server";
import { seo } from "../lib/seo";
import { Art } from "../components/SongRow";
import { BrowseSwitch } from "../components/BrowseSwitch";
import { smallCover } from "../lib/format";

export function loader() {
  const { albums, albumTracks } = db();
  return { albums: albums.map((a) => ({ slug: a.slug, title: a.title, artist: a.artist, year: a.year, cover: a.cover, count: albumTracks.get(a.id)?.length ?? 0 })) };
}

export function meta({ loaderData }: { loaderData?: ReturnType<typeof loader> }) {
  return seo({
    title: "Christadelphian music albums | Praise Library",
    description: `${loaderData?.albums.length ?? ""} albums of Christadelphian hymns and worship songs, with the songs on each and where to listen.`,
    path: "/albums/",
  });
}

export default function Albums() {
  const { albums } = useLoaderData<typeof loader>();
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Praise Library</Link> › <span aria-current="page">Albums</span></nav>
      <BrowseSwitch />
      <h1>Albums</h1>
      <p className="muted">Newest first. Open an album to see its songs in the library and where to listen.</p>
      <ul className="albumgrid">
        {albums.map((a) => (
          <li key={a.slug}>
            <Link to={`/albums/${a.slug}/`} className="covercard">
              <Art src={smallCover(a.cover)} size={200} />
              <span className="covercard-t">{a.title}</span>
              <span className="covercard-s">{[a.artist, a.year, `${a.count} song${a.count > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
